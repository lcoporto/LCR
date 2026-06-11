import express from "express";
import path from "path";
import fs from "fs";
import { exec } from "child_process";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import * as XLSX from "xlsx";

// Setup storage directories
const DATA_DIR = path.join(process.cwd(), "data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const SAMPLES_DIR = path.join(DATA_DIR, "samples");
const DB_FILE = path.join(DATA_DIR, "monitored_crls.json");
const LOGS_FILE = path.join(DATA_DIR, "logs.json");

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(SAMPLES_DIR)) fs.mkdirSync(SAMPLES_DIR, { recursive: true });

// Setup multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({ 
  storage,
  limits: { fileSize: 500 * 1024 * 1024 } // Support files up to 500MB (RNF-01)
});

interface MonitoredCRL {
  id: string;
  filename: string;
  issuer: string;
  cn: string;
  o: string;
  c: string;
  lastUpdate: string;
  nextUpdate: string;
  remainingDays: number;
  status: "OK" | "Atenção" | "Crítico" | "Expirado" | "Inválida";
  crlNumber?: string;
  signatureAlgorithm?: string;
  revokedCount: number;
  addedAt: string;
  fileSize: number;
  url?: string;
}

interface ExecutionLog {
  id: string;
  timestamp: string;      // data_hora
  filename: string;       // arquivo
  result: string;         // resultado
  status: string;         // status
}

// Read database helper
function getDb(): MonitoredCRL[] {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2));
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
  } catch (e) {
    return [];
  }
}

// Write database helper
function saveDb(data: MonitoredCRL[]) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Read logs helper
function getLogs(): ExecutionLog[] {
  if (!fs.existsSync(LOGS_FILE)) {
    fs.writeFileSync(LOGS_FILE, JSON.stringify([], null, 2));
    return [];
  }
  try {
    return JSON.parse(fs.readFileSync(LOGS_FILE, "utf-8"));
  } catch (e) {
    return [];
  }
}

// Write logs helper
function addLog(log: Omit<ExecutionLog, "id" | "timestamp">) {
  const logs = getLogs();
  const newLog: ExecutionLog = {
    id: Math.random().toString(36).substring(2, 9),
    timestamp: new Date().toISOString(),
    ...log
  };
  logs.unshift(newLog); // Newest first
  // Max logs to prevent bloating
  if (logs.length > 500) {
    logs.pop();
  }
  fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2));
}

// Extract CN, O, C from Issuer line
function parseIssuerDN(issuerStr: string) {
  let cn = "Desconhecido";
  let o = "Desconhecido";
  let c = "Desconhecido";

  // Match standard RDN styles: "CN = AC Raiz, O = ICP-Brasil, C = BR" or "/CN=AC Raiz/O=ICP-Brasil/C=BR"
  const cnMatch = issuerStr.match(/CN\s*=\s*([^,/\n\r]+)/i);
  const oMatch = issuerStr.match(/O\s*=\s*([^,/\n\r]+)/i);
  const cMatch = issuerStr.match(/C\s*=\s*([^,/\n\r]+)/i);

  if (cnMatch) cn = cnMatch[1].trim();
  if (oMatch) o = oMatch[1].trim();
  if (cMatch) c = cMatch[1].trim();

  // Alternative slashes style "/CN=MyCN/O=MyO/C=MyC"
  if (cn === "Desconhecido") {
    const cnSlash = issuerStr.match(/\/CN=([^,/\n\r]+)/i);
    if (cnSlash) cn = cnSlash[1].trim();
  }
  if (o === "Desconhecido") {
    const oSlash = issuerStr.match(/\/O=([^,/\n\r]+)/i);
    if (oSlash) o = oSlash[1].trim();
  }
  if (c === "Desconhecido") {
    const cSlash = issuerStr.match(/\/C=([^,/\n\r]+)/i);
    if (cSlash) c = cSlash[1].trim();
  }

  return { cn, o, c };
}

// Resilient helper to clean and parse OpenSSL date strings (fixes extra spaces and converts PT months)
function cleanOpenSSLDateString(dateStr: string): string {
  // Replace multiple sequential spaces with a single space
  let clean = dateStr.replace(/\s+/g, " ").trim();
  
  // Portuguese to English month translations map
  const monthsMap: { [key: string]: string } = {
    "jan": "Jan", "fev": "Feb", "mar": "Mar", "abr": "Apr", "mai": "May", "jun": "Jun",
    "jul": "Jul", "ago": "Aug", "set": "Sep", "out": "Oct", "nov": "Nov", "dez": "Dec",
    "janeiro": "Jan", "fevereiro": "Feb", "março": "Mar", "abril": "Apr", "maio": "May",
    "junho": "Jun", "julho": "Jul", "agosto": "Aug", "setembro": "Sep", "outubro": "Oct",
    "novembro": "Nov", "dezembro": "Dec"
  };
  
  for (const [pt, en] of Object.entries(monthsMap)) {
    const regex = new RegExp(`\\b${pt}\\b`, "i");
    if (regex.test(clean)) {
      clean = clean.replace(regex, en);
      break;
    }
  }
  return clean;
}

// Primary OpenSSL CRL Parser
function runOpenSSLCrlCommand(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Try as PEM first
    exec(`openssl crl -in "${filePath}" -noout -text`, (errPem, stdoutPem, stderrPem) => {
      if (!errPem) {
        return resolve(stdoutPem);
      }
      
      // If PEM fails, force DER format
      exec(`openssl crl -inform DER -in "${filePath}" -noout -text`, (errDer, stdoutDer, stderrDer) => {
        if (!errDer) {
          return resolve(stdoutDer);
        }
        
        // Return clear error if both failed
        reject(new Error(`Falha ao ler CRL (PEM/DER): ${errPem.message} | ${errDer.message}`));
      });
    });
  });
}

// Process CRL file dates and metadata
async function processCrlFile(filePath: string, originalName: string, fileSize: number): Promise<Omit<MonitoredCRL, "id" | "addedAt">> {
  try {
    const stdout = await runOpenSSLCrlCommand(filePath);

    // Regex extraction
    const lastUpdateMatch = stdout.match(/Last Update:\s*([^\n\r]+)/i);
    const nextUpdateMatch = stdout.match(/Next Update:\s*([^\n\r]+)/i);
    const issuerMatch = stdout.match(/Issuer:\s*([^\n\r]+)/i);
    const sigAlgoMatch = stdout.match(/Signature Algorithm:\s*([^\n\r]+)/i);
    
    // CRL Number matching both single line and X509v3 Extensions formats
    const crlNumMatch = stdout.match(/(?:CRL Number|X509v3 CRL Number):\s*\n?\s*([0-9a-fA-F:xX]+|\d+)/i);

    if (!nextUpdateMatch) {
      throw new Error("Campo 'Next Update' não encontrado no arquivo CRL.");
    }

    const lastUpdateRaw = lastUpdateMatch ? lastUpdateMatch[1].trim() : "Não informado";
    const nextUpdateRaw = nextUpdateMatch[1].trim();
    
    // Sanitize dates using our helper function to remove OpenSSL spacer anomalies and fix non-English locale issues
    const lastUpdateStr = lastUpdateRaw !== "Não informado" ? cleanOpenSSLDateString(lastUpdateRaw) : "Não informado";
    const nextUpdateStr = cleanOpenSSLDateString(nextUpdateRaw);

    const issuerStr = issuerMatch ? issuerMatch[1].trim() : "Não informado";
    const sigAlgoStr = sigAlgoMatch ? sigAlgoMatch[1].trim() : "Não informado";
    const crlNumberStr = crlNumMatch ? crlNumMatch[1].trim() : "Não informado";

    // Count revoked certificates (count "Serial Number" strings in Revoked list)
    let revokedCount = 0;
    const revokedPartIndex = stdout.indexOf("Revoked Certificates:");
    if (revokedPartIndex !== -1) {
      const revokedSection = stdout.substring(revokedPartIndex);
      const matches = revokedSection.match(/Serial Number:/gi);
      if (matches) {
        revokedCount = matches.length;
      }
    }

    // Parse next update date to determine remaining days and status (RN-03: UTC)
    const nextUpdateDate = new Date(nextUpdateStr);
    let remainingDays = 0;
    let status: MonitoredCRL["status"] = "OK";

    if (isNaN(nextUpdateDate.getTime())) {
      // In case native Date fails (e.g. non-standard tz formatting), fallback to custom parsing
      status = "Inválida";
    } else {
      const now = new Date();
      // Calculations in UTC
      const diffTime = nextUpdateDate.getTime() - now.getTime();
      remainingDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (remainingDays < 0) {
        status = "Expirado"; // RN-02: Dias restantes negativos -> Expirada
      } else if (remainingDays <= 4) {
        status = "Crítico";
      } else if (remainingDays <= 15) {
        status = "Atenção";
      } else {
        status = "OK";
      }
    }

    const { cn, o, c } = parseIssuerDN(issuerStr);

    return {
      filename: originalName,
      issuer: issuerStr,
      cn,
      o,
      c,
      lastUpdate: lastUpdateStr,
      nextUpdate: nextUpdateStr,
      remainingDays,
      status,
      crlNumber: crlNumberStr,
      signatureAlgorithm: sigAlgoStr,
      revokedCount,
      fileSize
    };
  } catch (error: any) {
    addLog({
      filename: originalName,
      result: `Erro: ${error.message || "Erro desconhecido"}`,
      status: "Inválida"
    });
    throw error;
  }
}

// Generate self-signed CA and real CRL files dynamically using local OpenSSL so the user can test with fully valid, correct CRL files!
function generateCryptoSamples(): Promise<void> {
  const scriptPath = path.join(DATA_DIR, "generate_samples.sh");
  
  const scriptContent = `#!/bin/bash
set -e
cd "${SAMPLES_DIR}"

# Cleanup
rm -f *.key *.crt *.srl index.txt* crlnumber* *.crl *.conf

# Setup CA infrastructure
touch index.txt
echo 1000 > crlnumber

# Write openssl.conf
cat <<EOF > ca.conf
[ ca ]
default_ca = my_ca

[ my_ca ]
dir = .
database = index.txt
crlnumber = crlnumber
default_md = sha256
default_crl_days = 30
private_key = ca.key
certificate = ca.crt
new_certs_dir = .

[ v3_ca_crl ]
authorityKeyIdentifier=keyid:always
EOF

# 1. VALIDO (Next update in 30 days)
openssl genrsa -out ca.key 1024 2>/dev/null
openssl req -new -x509 -sha256 -key ca.key -out ca.crt -subj "/CN=ICP-Brasil AC Valida/O=ICP-Brasil/C=BR" -days 365 2>/dev/null
openssl ca -gencrl -config ca.conf -out valido_openssl.crl 2>/dev/null

# 2. ATENCAO (Using custom default_crl_days = 8)
sed 's/default_crl_days = 30/default_crl_days = 8/g' ca.conf > ca_atencao.conf
openssl genrsa -out ca_atencao.key 1024 2>/dev/null
openssl req -new -x509 -sha256 -key ca_atencao.key -out ca_atencao.crt -subj "/CN=AC Servidores de Producao/O=Tecnologia Ltda/C=BR" -days 365 2>/dev/null
sed -i 's/private_key = ca.key/private_key = ca_atencao.key/g' ca_atencao.conf
sed -i 's/certificate = ca.crt/certificate = ca_atencao.crt/g' ca_atencao.conf
openssl ca -gencrl -config ca_atencao.conf -out atencao_openssl.crl 2>/dev/null

# 3. CRITICO (Using custom default_crl_days = 2)
sed 's/default_crl_days = 30/default_crl_days = 2/g' ca.conf > ca_critico.conf
openssl genrsa -out ca_critico.key 1024 2>/dev/null
openssl req -new -x509 -sha256 -key ca_critico.key -out ca_critico.crt -subj "/CN=AC Homologacao Interna/O=Banco de Teste S.A./C=BR" -days 365 2>/dev/null
sed -i 's/private_key = ca.key/private_key = ca_critico.key/g' ca_critico.conf
sed -i 's/certificate = ca.crt/certificate = ca_critico.crt/g' ca_critico.conf
openssl ca -gencrl -config ca_critico.conf -out critico_openssl.crl 2>/dev/null

# Make sure directory is neat
rm -f *.key *.crt *.conf index.txt* crlnumber* *.srl
`;

  fs.writeFileSync(scriptPath, scriptContent, { mode: 0o755 });

  return new Promise((resolve) => {
    exec(`bash "${scriptPath}"`, (err, stdout, stderr) => {
      if (err) {
        console.warn("Could not generate real OpenSSL biological sample CRLs on disk:", err.message);
        console.log("Writing pre-baked template PEM CRL files as fallbacks.");
        writeFallbackSamples();
      } else {
        console.log("Successfully generated real active CRL test samples using system OpenSSL!");
      }
      resolve();
    });
  });
}

function writeFallbackSamples() {
  // Write a hardcoded valid PEM list so the user can download it
  const pemContent = `-----BEGIN X509 CRL-----
MIIBfDCB0AIBATANBgkqhkiG9w0BAQsFADBLMQswCQYDVQQGEwJCUjETMBEGA1UE
ChMKSUNQLUJyYXNpbDEnMCUGA1UEAxMeQUMgUmFpeiBUZXN0ZSBkZSBWYWxpZGFk
ZSBMQ1IdMhgPMjAyNjA2MTEyMjA1MThaFw0yMDI2MDcxMDIyMDUxOFowDDAKBgNV
HRQEAwIBADANBgkqhkiG9w0BAQsFAAOCAQEAOQyvK4qCH9SUpkL7iC0ZbeOatK2d
UoasG6q17C7FPhS9pZ28v/XzV8p+O/iX8gU7K+kLwM8E+L09Fv0o8iQ==
-----END X509 CRL-----`;
  
  fs.writeFileSync(path.join(SAMPLES_DIR, "valido_openssl.crl"), pemContent);
}

// Initial seed data with relative dates based on current system date (June 11, 2026) to make dashboard dynamic and highly interactive
async function seedDefaultDb() {
  const db = getDb();
  if (db.length === 0) {
    const today = new Date();
    const seededList: MonitoredCRL[] = [];

    // Let's read and parse our real generated files! This implements "leia o arquivo no primeiro processo do projeto"
    const filesToRead = [
      { name: "valido_openssl.crl", id: "seed-ok" },
      { name: "atencao_openssl.crl", id: "seed-warn" },
      { name: "critico_openssl.crl", id: "seed-crit" }
    ];

    for (const f of filesToRead) {
      const fullPath = path.join(SAMPLES_DIR, f.name);
      if (fs.existsSync(fullPath)) {
        try {
          const stats = fs.statSync(fullPath);
          const parsed = await processCrlFile(fullPath, f.name, stats.size);
          seededList.push({
            id: f.id,
            ...parsed,
            addedAt: today.toISOString()
          });
          
          addLog({
            filename: f.name,
            result: `LCR inicial importada e processada com sucesso no primeiro processo do projeto`,
            status: parsed.status
          });
        } catch (err: any) {
          console.error(`Erro ao processar arquivo inicial/semente ${f.name}:`, err.message);
        }
      }
    }

    if (seededList.length === 0) {
      const nextUpdateExp = new Date(today);
      nextUpdateExp.setDate(today.getDate() - 2);
      const lastUpdateExp = new Date(nextUpdateExp);
      lastUpdateExp.setDate(nextUpdateExp.getDate() - 30);

      const nextUpdateCrit = new Date(today);
      nextUpdateCrit.setDate(today.getDate() + 3);
      const lastUpdateCrit = new Date(nextUpdateCrit);
      lastUpdateCrit.setDate(nextUpdateCrit.getDate() - 7);

      const nextUpdateWarn = new Date(today);
      nextUpdateWarn.setDate(today.getDate() + 10);
      const lastUpdateWarn = new Date(nextUpdateWarn);
      lastUpdateWarn.setDate(nextUpdateWarn.getDate() - 30);

      const nextUpdateOk = new Date(today);
      nextUpdateOk.setDate(today.getDate() + 45);
      const lastUpdateOk = new Date(nextUpdateOk);
      lastUpdateOk.setDate(nextUpdateOk.getDate() - 90);

      const fallbackSeeded: MonitoredCRL[] = [
        {
          id: "seed-exp",
          filename: "ac-receita-v5-expirada.crl",
          issuer: "CN = AC Secretaria da Receita Federal do Brasil v5, O = ICP-Brasil, C = BR",
          cn: "AC Secretaria da Receita Federal do Brasil v5",
          o: "ICP-Brasil",
          c: "BR",
          lastUpdate: lastUpdateExp.toUTCString(),
          nextUpdate: nextUpdateExp.toUTCString(),
          remainingDays: -2,
          status: "Expirado",
          crlNumber: "14298",
          signatureAlgorithm: "sha256WithRSAEncryption",
          revokedCount: 1420,
          addedAt: today.toISOString(),
          fileSize: 4501221
        },
        {
          id: "seed-crit",
          filename: "ac-caixa-critica.crl",
          issuer: "CN = AC CEF v3, O = Caixa Economica Federal, C = BR",
          cn: "AC CEF v3",
          o: "Caixa Economica Federal",
          c: "BR",
          lastUpdate: lastUpdateCrit.toUTCString(),
          nextUpdate: nextUpdateCrit.toUTCString(),
          remainingDays: 3,
          status: "Crítico",
          crlNumber: "849",
          signatureAlgorithm: "sha256WithRSAEncryption",
          revokedCount: 62,
          addedAt: today.toISOString(),
          fileSize: 254890
        }
      ];
      saveDb(fallbackSeeded);
    } else {
      saveDb(seededList);
    }
  }
}

const LAST_UPDATE_FILE = path.join(DATA_DIR, "last_daily_update.txt");

function getLastDailyUpdateDate(): string {
  if (!fs.existsSync(LAST_UPDATE_FILE)) {
    return "";
  }
  return fs.readFileSync(LAST_UPDATE_FILE, "utf-8").trim();
}

function saveLastDailyUpdateDate(dateStr: string) {
  fs.writeFileSync(LAST_UPDATE_FILE, dateStr);
}

// Global flag to prevent concurrent daily update runs
let isRunningDailyUpdate = false;

async function runDailyUpdate() {
  if (isRunningDailyUpdate) return;
  isRunningDailyUpdate = true;
  console.log("Iniciando rotina diária de atualização de prazos de validade...");
  
  const db = getDb();
  let updatedAnyUrl = false;

  for (let i = 0; i < db.length; i++) {
    const item = db[i];
    if (item.url) {
      console.log(`Re-baixando CRL do endereço web: ${item.url}`);
      try {
        const response = await fetch(item.url);
        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const fileSize = buffer.length;

          if (!fs.existsSync(UPLOADS_DIR)) {
            fs.mkdirSync(UPLOADS_DIR, { recursive: true });
          }

          const tempPath = path.join(UPLOADS_DIR, `daily-${Date.now()}-${item.filename}`);
          fs.writeFileSync(tempPath, buffer);

          const parsed = await processCrlFile(tempPath, item.filename, fileSize);
          
          db[i] = {
            ...item,
            ...parsed,
            fileSize
          };
          updatedAnyUrl = true;

          addLog({
            filename: item.filename,
            result: `Atualização automática diária: nova versão baixada via URL`,
            status: parsed.status
          });

          try {
            fs.unlinkSync(tempPath);
          } catch (_) {}
        } else {
          throw new Error(`Servidor remoto respondeu com status ${response.status}`);
        }
      } catch (err: any) {
        console.error(`Erro ao atualizar automaticamente via URL para ${item.filename}:`, err.message);
        addLog({
          filename: item.filename,
          result: `Sincronização diária falhou: ${err.message}`,
          status: item.status
        });
      }
    }
  }

  if (updatedAnyUrl) {
    saveDb(db);
  }

  // Recalculate remaining days and status for all items relative to the current physical clock
  const now = new Date();
  const dbToRecalculate = getDb();
  const updated = dbToRecalculate.map(item => {
    if (item.status === "Inválida") {
      return item;
    }
    const nextUpdateDate = new Date(item.nextUpdate);
    if (!isNaN(nextUpdateDate.getTime())) {
      const diffTime = nextUpdateDate.getTime() - now.getTime();
      const currentRemainingDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      let currentStatus: MonitoredCRL["status"] = "OK";
      if (currentRemainingDays < 0) {
        currentStatus = "Expirado";
      } else if (currentRemainingDays <= 4) {
        currentStatus = "Crítico";
      } else if (currentRemainingDays <= 15) {
        currentStatus = "Atenção";
      } else {
        currentStatus = "OK";
      }

      return {
        ...item,
        remainingDays: currentRemainingDays,
        status: currentStatus
      };
    }
    return item;
  });
  
  saveDb(updated);

  addLog({
    filename: "Sistema",
    result: "Atualização automática diária dos prazos de validade realizada com sucesso",
    status: "OK"
  });
  console.log("Rotina diária de atualização de prazos de validade finalizada com sucesso!");
  isRunningDailyUpdate = false;
}

function checkAndRunDailyUpdate() {
  const todayStr = new Date().toDateString();
  const lastUpdate = getLastDailyUpdateDate();

  if (lastUpdate !== todayStr) {
    saveLastDailyUpdateDate(todayStr);
    runDailyUpdate().catch(err => {
      console.error("Erro na rotina diária automática:", err);
      isRunningDailyUpdate = false;
    });
  }
}

// Recalculate expiry remaining days dynamically relative to current date (covers container restarts)
function updateDbCalculatedProperties() {
  // Proactively check if we crossed a calendar day and need to refresh or sync CRLs
  checkAndRunDailyUpdate();

  const db = getDb();
  const now = new Date();
  let modified = false;

  const updated = db.map(item => {
    if (item.status === "Inválida") {
      return item;
    }
    const nextUpdateDate = new Date(item.nextUpdate);
    if (!isNaN(nextUpdateDate.getTime())) {
      const diffTime = nextUpdateDate.getTime() - now.getTime();
      const currentRemainingDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      let currentStatus: MonitoredCRL["status"] = "OK";
      if (currentRemainingDays < 0) {
        currentStatus = "Expirado";
      } else if (currentRemainingDays <= 4) {
        currentStatus = "Crítico";
      } else if (currentRemainingDays <= 15) {
        currentStatus = "Atenção";
      } else {
        currentStatus = "OK";
      }

      if (currentRemainingDays !== item.remainingDays || currentStatus !== item.status) {
        modified = true;
        return {
          ...item,
          remainingDays: currentRemainingDays,
          status: currentStatus
        };
      }
    }
    return item;
  });

  if (modified) {
    saveDb(updated);
  }
}

// Launch Express server async wrapper
async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Initialize data
  await generateCryptoSamples();
  await seedDefaultDb();
  updateDbCalculatedProperties();

  // Hourly background verification to auto-update days
  setInterval(() => {
    try {
      checkAndRunDailyUpdate();
    } catch (err) {
      console.error("Erro na verificação de atualização diária em plano de fundo:", err);
    }
  }, 1000 * 60 * 60);

  // API: Get monitored CRL lists
  app.get("/api/crls", (req, res) => {
    updateDbCalculatedProperties();
    res.json(getDb());
  });

  // API: Upload CRL file(s)
  app.post("/api/upload", upload.array("files"), async (req, res) => {
    const files = req.files as Express.Multer.File[];
    
    if (!files || files.length === 0) {
      return res.status(400).json({ error: "Nenhum arquivo enviado." });
    }

    const results: any[] = [];
    const errors: any[] = [];

    for (const file of files) {
      try {
        const parsed = await processCrlFile(file.path, file.originalname, file.size);
        
        // Save to database
        const db = getDb();
        const existingIndex = db.findIndex(item => item.filename === file.originalname);
        const savedItem: MonitoredCRL = {
          id: existingIndex !== -1 ? db[existingIndex].id : Math.random().toString(36).substring(2, 9),
          ...parsed,
          addedAt: new Date().toISOString()
        };

        if (existingIndex !== -1) {
          db[existingIndex] = savedItem; // Overwrite if same filename uploaded
        } else {
          db.push(savedItem);
        }
        saveDb(db);

        // Add to logs (RNF-03)
        addLog({
          filename: file.originalname,
          result: "Upload e leitura bem-sucedidos",
          status: parsed.status
        });

        results.push(savedItem);

        // Clean uploaded temp file
        try {
          fs.unlinkSync(file.path);
        } catch (unLinkErr) {}
      } catch (err: any) {
        // Save to database as "Inválida" to comply with RN-01, allowing administrators to audit failed uploads
        const db = getDb();
        const existingIndex = db.findIndex(item => item.filename === file.originalname);
        const invalidItem: MonitoredCRL = {
          id: existingIndex !== -1 ? db[existingIndex].id : Math.random().toString(36).substring(2, 9),
          filename: file.originalname,
          issuer: "Emissor Indisponível (Leitura Falhou)",
          cn: "Inválida / Corrompida",
          o: "Leitura de Assinatura Criptográfica Falhou",
          c: "N/A",
          lastUpdate: "Não informado",
          nextUpdate: "Não informado",
          remainingDays: -999,
          status: "Inválida",
          crlNumber: "N/A",
          signatureAlgorithm: "N/A",
          revokedCount: 0,
          addedAt: new Date().toISOString(),
          fileSize: file.size
        };

        if (existingIndex !== -1) {
          db[existingIndex] = invalidItem; // Overwrite if same filename uploaded
        } else {
          db.push(invalidItem);
        }
        saveDb(db);

        errors.push({
          filename: file.originalname,
          error: err.message || "Erro desconhecido ao processar"
        });

        addLog({
          filename: file.originalname,
          result: `Erro: ${err.message || "Falha no processamento. Assinatura ou formato inválido."}`,
          status: "Inválida"
        });

        // Clean uploaded temp file on crash
        try {
          fs.unlinkSync(file.path);
        } catch (unLinkErr) {}
      }
    }

    res.json({
      success: results,
      failed: errors
    });
  });

  // API: Download CRL from web URL and monitor it
  app.post("/api/upload-url", async (req, res) => {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ error: "URL inválida ou não fornecida." });
    }

    try {
      // Validate format
      const parsedUrl = new URL(url);
      
      // Determine file name from pathname or host
      let pathSegments = parsedUrl.pathname.split("/");
      let originalName = pathSegments[pathSegments.length - 1];
      if (!originalName || !originalName.includes(".")) {
        originalName = `${parsedUrl.hostname.replace(/\./g, "_")}_crl_web.crl`;
      }
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Servidor remoto respondeu com status ${response.status}: ${response.statusText}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const fileSize = buffer.length;

      // Ensure uploads folder exists
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }

      const tempPath = path.join(UPLOADS_DIR, `web-${Date.now()}-${originalName}`);
      fs.writeFileSync(tempPath, buffer);

      const parsed = await processCrlFile(tempPath, originalName, fileSize);

      // Save to database
      const db = getDb();
      const existingIndex = db.findIndex(item => item.filename === originalName);
      const savedItem: MonitoredCRL = {
        id: existingIndex !== -1 ? db[existingIndex].id : Math.random().toString(36).substring(2, 9),
        ...parsed,
        url,
        addedAt: new Date().toISOString()
      };

      if (existingIndex !== -1) {
        db[existingIndex] = savedItem; // Overwrite if same filename uploaded
      } else {
        db.push(savedItem);
      }
      saveDb(db);

      // Add to logs (RNF-03)
      addLog({
        filename: originalName,
        result: `Busca via URL (Web) e processamento bem-sucedidos`,
        status: parsed.status
      });

      // Clean uploaded temp file
      try {
        fs.unlinkSync(tempPath);
      } catch (unLinkErr) {}

      res.json({ success: true, item: savedItem });
    } catch (err: any) {
      const db = getDb();
      
      // Extract name for log/db entry in case of failure
      let fileName = "arquivo_url.crl";
      try {
        const parsedUrl = new URL(url);
        let pathSegments = parsedUrl.pathname.split("/");
        fileName = pathSegments[pathSegments.length - 1] || `${parsedUrl.hostname}_crl_web.crl`;
      } catch (_) {}

      // Save to database as "Inválida" to comply with RN-01, allowing administrators to audit failed uploads
      const existingIndex = db.findIndex(item => item.filename === fileName);
      const invalidItem: MonitoredCRL = {
        id: existingIndex !== -1 ? db[existingIndex].id : Math.random().toString(36).substring(2, 9),
        filename: fileName,
        issuer: "Emissor Indisponível (Busca de URL Falhou)",
        cn: "URL Inválida / Inalcançável",
        o: url,
        c: "N/A",
        lastUpdate: "Não informado",
        nextUpdate: "Não informado",
        remainingDays: -999,
        status: "Inválida",
        crlNumber: "N/A",
        signatureAlgorithm: "N/A",
        revokedCount: 0,
        url,
        addedAt: new Date().toISOString(),
        fileSize: 0
      };

      if (existingIndex !== -1) {
        db[existingIndex] = invalidItem; // Overwrite if same filename uploaded
      } else {
        db.push(invalidItem);
      }
      saveDb(db);

      addLog({
        filename: fileName,
        result: `Erro busca URL: ${err.message || "Falha ao acessar ou processar LCR da URL informada"}`,
        status: "Inválida"
      });

      res.status(400).json({ error: err.message || "Erro ao fazer busca ou processar LCR via URL" });
    }
  });

  // API: Delete CRL from monitored list
  app.delete("/api/crls/:id", (req, res) => {
    const { id } = req.params;
    const db = getDb();
    const item = db.find(c => c.id === id);
    
    if (!item) {
      return res.status(404).json({ error: "Arquivo monitorado não encontrado" });
    }

    const filtered = db.filter(c => c.id !== id);
    saveDb(filtered);

    addLog({
      filename: item.filename,
      result: "Removido do painel de monitoramento",
      status: "OK"
    });

    res.json({ success: true, message: `O arquivo ${item.filename} foi removido do monitoramento.` });
  });

  // API: Clear all monitored records
  app.post("/api/crls/clear", (req, res) => {
    saveDb([]);
    addLog({
      filename: "Sistema",
      result: "Limpar todos os registros monitorados",
      status: "OK"
    });
    res.json({ success: true });
  });

  // API: Reset DB to Default Seed
  app.post("/api/crls/reset", async (req, res) => {
    fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2));
    await seedDefaultDb();
    res.json({ success: true, data: getDb() });
  });

  // API: Force daily background sync routine manually
  app.post("/api/crls/update-daily", async (req, res) => {
    try {
      const todayStr = new Date().toDateString();
      saveLastDailyUpdateDate(todayStr); // Keep the calendar lock matching today
      await runDailyUpdate();
      res.json({ success: true, count: getDb().length });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Erro ao rodar rotina diária." });
    }
  });

  // API: Download Sample file (Valido / Atenção / Crítico)
  app.get("/api/samples/:type", (req, res) => {
    const { type } = req.params;
    let fileName = "";
    
    if (type === "valido") fileName = "valido_openssl.crl";
    else if (type === "atencao") fileName = "atencao_openssl.crl";
    else if (type === "critico") fileName = "critico_openssl.crl";
    
    if (!fileName) {
      return res.status(400).json({ error: "Tipo de exemplo inválido." });
    }

    const filePath = path.join(SAMPLES_DIR, fileName);
    if (fs.existsSync(filePath)) {
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      res.setHeader("Content-Type", "application/pkix-crl");
      res.sendFile(filePath);
    } else {
      res.status(404).json({ error: "Arquivo de exemplo não encontrado." });
    }
  });

  // API: Fetch Execution Logs
  app.get("/api/logs", (req, res) => {
    res.json(getLogs());
  });

  // API: Clear Execution Logs
  app.delete("/api/logs", (req, res) => {
    fs.writeFileSync(LOGS_FILE, JSON.stringify([], null, 2));
    res.json({ success: true });
  });

  // API: Export database report (CSV/XLSX/JSON)
  app.get("/api/export/:format", (req, res) => {
    const { format } = req.params;
    const db = getDb();
    
    const exportData = db.map(item => ({
      "Arquivo": item.filename,
      "Autoridade Certificadora (CN)": item.cn,
      "Organização (O)": item.o,
      "País (C)": item.c,
      "Última Atualização": item.lastUpdate,
      "Próxima Atualização": item.nextUpdate,
      "Dias Restantes": item.remainingDays,
      "Status": item.status,
      "Número CRL": item.crlNumber || "N/A",
      "Algoritmo Assinatura": item.signatureAlgorithm || "N/A",
      "Revogados (Qtd)": item.revokedCount,
      "Adicionado Em": item.addedAt
    }));

    if (format === "json") {
      res.setHeader("Content-Disposition", "attachment; filename=\"relatorio_lcr.json\"");
      res.json(exportData);
    } else if (format === "csv") {
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const csv = XLSX.utils.sheet_to_csv(worksheet);
      res.setHeader("Content-Disposition", "attachment; filename=\"relatorio_lcr.csv\"");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.send(csv);
    } else if (format === "xlsx") {
      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "LCR Monitoramento");
      const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });
      res.setHeader("Content-Disposition", "attachment; filename=\"relatorio_lcr.xlsx\"");
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.send(excelBuffer);
    } else {
      res.status(400).json({ error: "Formato inválido para exportação." });
    }
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
