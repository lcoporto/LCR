import React, { useEffect, useState } from "react";
import { MonitoredCRL } from "../types";
import { 
  ShieldCheck, ShieldAlert, AlertTriangle, Calendar, Clock, 
  Hash, Award, AlertCircle, Bookmark, Layers, Activity
} from "lucide-react";
import { motion } from "motion/react";

interface CRLInspectorProps {
  crl: MonitoredCRL | null;
  onDelete: (id: string) => void;
}

export default function CRLInspector({ crl, onDelete }: CRLInspectorProps) {
  const [percentElapsed, setPercentElapsed] = useState(0);
  const [percentRemaining, setPercentRemaining] = useState(100);
  const [nowText, setNowText] = useState("");

  useEffect(() => {
    // Update current system state clock
    const updateTime = () => {
      const now = new Date();
      setNowText(now.toLocaleTimeString("pt-BR") + " UTC/GMT");
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!crl || crl.status === "Inválida") {
      setPercentElapsed(0);
      setPercentRemaining(100);
      return;
    }

    try {
      const last = new Date(crl.lastUpdate);
      const next = new Date(crl.nextUpdate);
      const now = new Date();

      if (isNaN(last.getTime()) || isNaN(next.getTime())) {
        return;
      }

      const totalLifetime = next.getTime() - last.getTime();
      const elapsed = now.getTime() - last.getTime();

      if (totalLifetime <= 0) return;

      const calcPercentElapsed = Math.min(100, Math.max(0, (elapsed / totalLifetime) * 100));
      setPercentElapsed(Number(calcPercentElapsed.toFixed(1)));
      setPercentRemaining(Number((100 - calcPercentElapsed).toFixed(1)));
    } catch (e) {
      console.error("Erro ao calcular linhas de tempo da LCR:", e);
    }
  }, [crl]);

  // Handle human-readable file sizes
  const formatBytes = (bytes: number) => {
    if (bytes === 0 || !bytes) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Helper to format date strings to Brazilian layout
  const formatDateBrazil = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      
      const day = String(d.getUTCDate()).padStart(2, "0");
      const month = String(d.getUTCMonth() + 1).padStart(2, "0");
      const year = d.getUTCFullYear();
      const hours = String(d.getUTCHours()).padStart(2, "0");
      const minutes = String(d.getUTCMinutes()).padStart(2, "0");
      
      return `${day}/${month}/${year} às ${hours}:${minutes} UTC`;
    } catch (e) {
      return dateStr;
    }
  };

  if (!crl) {
    return (
      <div className="bg-[#0F0F11] rounded-sm border border-[#2D2D2A] p-8 text-center flex flex-col items-center justify-center min-h-[350px]">
        <div className="w-12 h-12 border border-[#2D2D2A] rounded-sm flex items-center justify-center text-[#888880] mb-4 bg-[#161618]">
          <Activity className="w-5 h-5 animate-pulse text-[#D4AF37]" />
        </div>
        <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#F4EFE6] font-display">
          Painel de Inspeção Ativo LCR
        </h3>
        <p className="text-xs text-[#888880] max-w-xs mt-2 leading-relaxed">
          Selecione uma Lista de Certificados Revogados (LCR) no painel ao lado para processar o rastro de metadados, conformidade regulamentar e tempos de validade restantes.
        </p>
      </div>
    );
  }

  const isInvalid = crl.status === "Inválida";
  const isExpired = crl.status === "Expirado";
  const isCritical = crl.status === "Crítico";
  const isAttention = crl.status === "Atenção";

  // Recommendation builder based on LCR condition
  const getRecommendation = () => {
    if (isInvalid) {
      return "O arquivo possui formato inválido, assinatura corrompida ou não obedece à especificação RFC 5280 da ICP-Brasil. O upload continuará marcado para fins de auditoria, mas deve ser substituído por uma assinatura LCR DER/PEM válida imediatamente.";
    }
    if (isExpired) {
      return "ALERTA DE SEGURANÇA: Esta LCR está fora do próximo período de atualização projetado e sua estrutura expirou. Sistemas dependentes podem rejeitar transações de segurança e login de usuários. Baixe e recarregue a versão atualizada da AC imediatamente.";
    }
    if (isCritical) {
      return "RENOVAÇÃO RECOMENDADA: A LCR atual entrará no período de expiração final em menos de 5 dias. Provedores de serviços de PKI devem agendar o download e atualização do arquivo para assegurar a continuidade operacional.";
    }
    if (isAttention) {
      return "AVISO PRÉVIO: Período de meia-vida excedido. Apenas observe as agendas de roteamento para garantir a sincronização automatizada sem prejuízos antes da data de expiração de segurança.";
    }
    return "CONFORMIDADE EXCELENTE: A lista está ativa, válida e opera com alta margem de segurança regulamentar (> 15 dias restante). Os metadados de assinatura foram verificados sob o padrão OpenSSL.";
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="bg-[#0F0F11] rounded-sm border border-[#2D2D2A] overflow-hidden shadow-2xl flex flex-col"
    >
      {/* Title Bar Section */}
      <div className="p-5 border-b border-[#2D2D2A] bg-[#161618]/40 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 bg-[#D4AF37] rotate-45"></div>
          <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4EFE6] font-display">
            Ficha Técnica de Auditoria
          </h3>
        </div>
        <span className="text-[9px] font-mono text-[#888880] uppercase tracking-wider bg-[#0A0A0B] border border-[#2D2D2A] px-2 py-1 rounded-sm">
          Filtro ID: {crl.id}
        </span>
      </div>

      {/* Main File Header Block */}
      <div className="p-6 border-b border-[#2D2D2A] bg-[#0A0A0B]/40 flex flex-col sm:flex-row justify-between items-start gap-4">
        <div className="overflow-hidden flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm font-semibold text-[#F4EFE6] font-mono truncate max-w-full" title={crl.filename}>
              {crl.filename}
            </h4>
            <span className="text-[9px] font-mono text-[#888880] bg-[#161618] border border-[#2D2D2A] px-1.5 py-0.5 rounded-sm">
              {formatBytes(crl.fileSize)}
            </span>
          </div>
          <p className="text-[10px] text-[#888880] font-sans mt-1.5 truncate" title={crl.cn}>
            AC Emissora: <span className="text-[#E0D7C6] font-bold">{crl.cn}</span>
          </p>
          <span className="text-[9px] text-[#555550] block mt-1 font-mono">
            Registrado em: {formatDateBrazil(crl.addedAt)}
          </span>
        </div>

        {/* Dynamic Status Badge */}
        <div className="flex-shrink-0 self-start sm:self-center">
          {isInvalid ? (
            <span className="px-3 py-1.5 rounded-sm text-[10px] font-bold bg-rose-950/30 text-rose-400 border border-rose-900 flex items-center gap-1.5 uppercase tracking-wider">
              <AlertCircle className="w-3.5 h-3.5 text-rose-500" /> Falha Crítica
            </span>
          ) : isExpired ? (
            <span className="px-3 py-1.5 rounded-sm text-[10px] font-bold bg-[#161618] text-[#888880] border border-[#2D2D2A] flex items-center gap-1.5 uppercase tracking-wider">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600 animate-pulse" /> Expirada
            </span>
          ) : isCritical ? (
            <span className="px-3 py-1.5 rounded-sm text-[10px] font-bold bg-rose-950/30 text-rose-450 border border-rose-900 flex items-center gap-1.5 uppercase tracking-wider">
              <AlertCircle className="w-3.5 h-3.5 text-rose-500 animate-pulse" /> Crítico
            </span>
          ) : isAttention ? (
            <span className="px-3 py-1.5 rounded-sm text-[10px] font-bold bg-amber-950/20 text-amber-450 border border-amber-900 flex items-center gap-1.5 uppercase tracking-wider">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" /> Atenção
            </span>
          ) : (
            <span className="px-3 py-1.5 rounded-sm text-[10px] font-bold bg-emerald-950/20 text-emerald-400 border border-emerald-900 flex items-center gap-1.5 uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Conforme
            </span>
          )}
        </div>
      </div>

      {/* Expiry Chronological Timeline Section */}
      {!isInvalid ? (
        <div className="p-6 border-b border-[#2D2D2A] space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[#888880] uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#D4AF37]" /> Linha de Vida do Lote
            </span>
            <span className="text-[10px] font-mono text-[#D4AF37] font-semibold">
              Restam {crl.remainingDays <= 0 ? 0 : crl.remainingDays} dias
            </span>
          </div>

          {/* Time Visual Meter */}
          <div className="relative w-full h-2.5 bg-[#161618] border border-[#2D2D2A] rounded-full overflow-hidden">
            <div 
              className={`h-full transition-all duration-500 ${
                isExpired ? "bg-rose-600" : isCritical ? "bg-rose-500" : isAttention ? "bg-amber-500" : "bg-emerald-500"
              }`}
              style={{ width: `${percentElapsed}%` }}
            ></div>
          </div>

          {/* Scale dates */}
          <div className="grid grid-cols-2 gap-4 text-[10px] font-mono">
            <div>
              <span className="text-[#555550] block uppercase tracking-wider mb-1">Última Emissão:</span>
              <span className="text-[#888880]" title={crl.lastUpdate}>
                {formatDateBrazil(crl.lastUpdate)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[#555550] block uppercase tracking-wider mb-1">Próxima Atualização:</span>
              <span className={`font-semibold ${isExpired ? "text-rose-450" : isCritical ? "text-rose-400" : "text-[#E0D7C6]"}`} title={crl.nextUpdate}>
                {formatDateBrazil(crl.nextUpdate)}
              </span>
            </div>
          </div>

          {/* Numeric Life-Cycle Proportions */}
          <div className="bg-[#161618] border border-[#2D2D2A]/80 p-3 rounded-sm grid grid-cols-2 text-center text-[10px] font-mono">
            <div className="border-r border-[#2D2D2A]">
              <span className="text-[#555550] block uppercase mb-1">Consumido</span>
              <span className="text-[#E0D7C6] text-xs font-semibold">{percentElapsed}% do prazo</span>
            </div>
            <div>
              <span className="text-[#555550] block uppercase mb-1">Margem Útil</span>
              <span className="text-[#D4AF37] text-xs font-semibold">{percentRemaining}% de segurança</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 border-b border-[#2D2D2A] bg-rose-950/5">
          <div className="flex gap-3 text-rose-400">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <h5 className="text-[11px] font-bold uppercase tracking-wider">Cronologia Inviabilizada</h5>
              <p className="text-[10px] leading-relaxed text-[#888880] mt-1">
                Como a descriptografia do arquivo com motor OpenSSL resultou em erro crítico de assinatura ou formato, as datas regulamentares Last Update / Next Update e a contagem de dias remanescentes não puderam ser estimadas pelo monitor com segurança determinística.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Cryptographic properties cards */}
      <div className="p-6 border-b border-[#2D2D2A] grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* LCR Serial / Number */}
        <div className="bg-[#161618] border border-[#2D2D2A] rounded-sm p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[#888880]">
            <Hash className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-[9px] uppercase tracking-wider font-semibold">Número da LCR</span>
          </div>
          <span className="text-sm font-semibold font-mono text-[#E0D7C6] mt-2 block truncate" title={crl.crlNumber}>
            {crl.crlNumber && crl.crlNumber !== "N/A" ? `#${crl.crlNumber}` : "Indisponível"}
          </span>
        </div>

        {/* Algorithm Signature */}
        <div className="bg-[#161618] border border-[#2D2D2A] rounded-sm p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[#888880]">
            <Award className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-[9px] uppercase tracking-wider font-semibold">Algoritmo</span>
          </div>
          <span className="text-xs font-semibold font-mono text-[#E0D7C6] mt-2 block truncate" title={crl.signatureAlgorithm}>
            {crl.signatureAlgorithm && crl.signatureAlgorithm !== "N/A" ? crl.signatureAlgorithm : "Indeterminado"}
          </span>
        </div>

        {/* Revocations Counter */}
        <div className="bg-[#161618] border border-[#2D2D2A] rounded-sm p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[#888880]">
            <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-[9px] uppercase tracking-wider font-semibold">Cadastros Revogados</span>
          </div>
          <span className="text-sm font-bold font-mono text-[#E0D7C6] mt-2 block">
            {crl.revokedCount} certificados
          </span>
        </div>
      </div>

      {/* Issuer Certificate DN fields breakdown */}
      <div className="p-6 border-b border-[#2D2D2A] space-y-3">
        <span className="text-[10px] font-semibold text-[#888880] uppercase tracking-wider flex items-center gap-1.5">
          <Bookmark className="w-3.5 h-3.5 text-[#D4AF37]" /> Autoridade Certificadora (DN)
        </span>
        <div className="bg-[#161618] border border-[#2D2D2A] p-4 rounded-sm space-y-3 font-sans text-xs">
          <div className="grid grid-cols-3 border-b border-[#2D2D2A]/65 pb-2">
            <span className="text-[#555550] uppercase font-mono text-[9px] tracking-wider self-center">CN (Common Name)</span>
            <span className="col-span-2 text-[#E0D7C6] font-medium truncate" title={crl.cn}>{crl.cn}</span>
          </div>
          <div className="grid grid-cols-3 border-b border-[#2D2D2A]/65 pb-2">
            <span className="text-[#555550] uppercase font-mono text-[9px] tracking-wider self-center">O (Organization)</span>
            <span className="col-span-2 text-[#E0D7C6] font-medium truncate" title={crl.o}>{crl.o || "N/A"}</span>
          </div>
          <div className="grid grid-cols-3">
            <span className="text-[#555550] uppercase font-mono text-[9px] tracking-wider self-center">C (Country)</span>
            <span className="col-span-2 text-[#E0D7C6] font-semibold font-mono">{crl.c || "N/A"}</span>
          </div>
        </div>
        <div className="text-[9px] text-[#555550] font-mono leading-relaxed bg-[#0A0A0B] p-2.5 rounded-sm border border-[#2D2D2A]/40 truncate" title={crl.issuer}>
          Raw DN: {crl.issuer}
        </div>
      </div>

      {/* Actionable compliance recommendation and feedback */}
      <div className="p-6 bg-[#0A0A0B]/60 mt-auto">
        <div className="flex flex-col gap-2">
          <span className="text-[9px] uppercase tracking-widest text-[#888880] font-bold">Resolução de Conformidade</span>
          <p className="text-xs text-[#888880] leading-relaxed italic bg-[#161618] border border-[#2D2D2A] p-4 rounded-sm text-justify">
            "{getRecommendation()}"
          </p>
        </div>
      </div>
    </motion.div>
  );
}
