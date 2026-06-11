import React, { useEffect, useState } from "react";
import { MonitoredCRL, ExecutionLog } from "./types";
import KPIs from "./components/KPIs";
import UploadZone from "./components/UploadZone";
import CRLTable from "./components/CRLTable";
import CRLInspector from "./components/CRLInspector";
import SystemLogs from "./components/SystemLogs";
import AlertBanner from "./components/AlertBanner";
import { ShieldCheck, RefreshCw, Layers } from "lucide-react";
import { motion } from "motion/react";

export default function App() {
  const [crls, setCrls] = useState<MonitoredCRL[]>([]);
  const [logs, setLogs] = useState<ExecutionLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [syncTime, setSyncTime] = useState<string>("");
  const [selectedCrlId, setSelectedCrlId] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const crlRes = await fetch("/api/crls");
      const logRes = await fetch("/api/logs");
      
      if (crlRes.ok && logRes.ok) {
        const crlData = await crlRes.json();
        const logData = await logRes.json();
        setCrls(crlData);
        setLogs(logData);
      }
    } catch (e) {
      console.error("Falha ao sincronizar dados com o servidor:", e);
    } finally {
      setLoading(false);
      setSyncTime(new Date().toLocaleTimeString("pt-BR"));
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Visual selection sync helper (auto-selects newly uploaded/added files)
  useEffect(() => {
    if (crls.length > 0) {
      const exists = crls.some(c => c.id === selectedCrlId);
      if (!selectedCrlId || !exists) {
        const sorted = [...crls].sort((a, b) => {
          const timeA = a.addedAt ? new Date(a.addedAt).getTime() : 0;
          const timeB = b.addedAt ? new Date(b.addedAt).getTime() : 0;
          return timeB - timeA;
        });
        setSelectedCrlId(sorted[0].id);
      }
    } else {
      setSelectedCrlId(null);
    }
  }, [crls, selectedCrlId]);

  const handleUploadSuccess = () => {
    fetchData();
  };

  const handleDelete = async (id: string) => {
    setIsUpdating(true);
    try {
      const res = await fetch(`/api/crls/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleClearAll = async () => {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/crls/clear", {
        method: "POST",
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleResetSeed = async () => {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/crls/reset", {
        method: "POST",
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUpdateDaily = async () => {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/crls/update-daily", {
        method: "POST",
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (e) {
      console.error("Erro ao realizar atualização diária dos prazos:", e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleClearLogs = async () => {
    try {
      const res = await fetch("/api/logs", {
        method: "DELETE",
      });
      if (res.ok) {
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#E0D7C6] font-sans selection:bg-[#D4AF37] selection:text-[#0A0A0B]">
      {/* Header Bar */}
      <header className="bg-[#0A0A0B] text-[#E0D7C6] border-b border-[#2D2D2A] sticky top-0 z-30 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-17 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-5 h-5 border-2 border-[#D4AF37] rotate-45 flex-shrink-0"></div>
            <div>
              <h1 className="text-sm font-bold font-display uppercase tracking-[0.3em] text-[#F4EFE6] leading-none">
                LCR Sentinel
              </h1>
              <p className="text-[9px] uppercase tracking-widest text-[#888880] mt-1 font-sans">
                Auditoria ICP-Brasil com Motor OpenSSL
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {syncTime && (
              <span className="text-[10px] text-[#888880] uppercase tracking-widest font-mono hidden sm:inline">
                Sincronizado: {syncTime}
              </span>
            )}
            <button
              onClick={fetchData}
              disabled={loading || isUpdating}
              className="p-2 border border-[#2D2D2A] hover:border-[#D4AF37] bg-[#161618] disabled:opacity-40 rounded-sm transition-all text-[#888880] hover:text-[#D4AF37] cursor-pointer"
              title="Sincronizar dados"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${(loading || isUpdating) ? "animate-spin" : ""}`} />
            </button>
            <div className="h-8 w-px bg-[#2D2D2A] hidden sm:block"></div>
            <div className="hidden sm:flex items-center gap-2 text-[10px] uppercase tracking-widest bg-[#0F0F11] text-[#D4AF37] px-3 py-2 rounded-sm border border-[#2D2D2A]">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span className="font-mono font-medium">Conexão Segura</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Urgent Expiry Alert Banner */}
        <AlertBanner crls={crls} />

        {/* Brand Hero introduction */}
        <div className="mb-8 border-b border-[#2D2D2A] pb-6">
          <h2 className="font-serif text-3xl md:text-4xl italic text-[#F4EFE6] tracking-tight">
            Gestão de Validade de Lista de Certificados Revogados
          </h2>
          <p className="text-sm text-[#888880] mt-2 max-w-3xl leading-relaxed">
            Monitore instantaneamente a integridade e expiração de seus arquivos LCR/CRL em conformidade com as normas ICP-Brasil. O Sentinel calcula o tempo de vida restante utilizando processamento determinístico.
          </p>
        </div>

        {/* Upload Zone no início do projeto */}
        <div className="mb-8">
          <UploadZone onUploadSuccess={handleUploadSuccess} />
        </div>

        {/* Dynamic KPIs (Section 9 KPIs) */}
        <KPIs crls={crls} />

        {/* Dashboard Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Grid: LCR Tables */}
          <div className="lg:col-span-2 space-y-6">
            <CRLTable
              crls={crls}
              onDelete={handleDelete}
              onClearAll={handleClearAll}
              onResetSeed={handleResetSeed}
              onUpdateDaily={handleUpdateDaily}
              isUpdating={isUpdating}
              selectedId={selectedCrlId}
              onSelect={setSelectedCrlId}
            />

            {/* Complete technical inspector for the active/selected file */}
            <CRLInspector 
              crl={crls.find(c => c.id === selectedCrlId) || null}
              onDelete={handleDelete}
            />
          </div>

          {/* Side Toolbar: Instructions and Audit Logging Logs */}
          <div className="space-y-6">
            {/* Audit Log Box */}
            <SystemLogs logs={logs} onClearLogs={handleClearLogs} />

            {/* Manual instructions / business rules */}
            <div className="bg-[#0F0F11] rounded-sm border border-[#2D2D2A] p-6">
              <h3 className="text-[10px] uppercase tracking-[0.3em] text-[#D4AF37] font-semibold mb-4">
                Políticas de Validade da Infraestrutura
              </h3>
              <ul className="space-y-3.5 text-xs text-[#888880] font-sans">
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 bg-[#D4AF37] rounded-full mt-1.5 flex-shrink-0"></span>
                  <span>
                    <strong className="text-[#E0D7C6]">Conformidade ICP-Brasil</strong>: CRLs devem ser atualizadas antes do tempo estipulado em <span className="font-mono text-[10px] text-[#D4AF37]">Next Update</span>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 bg-[#888880] rounded-full mt-1.5 flex-shrink-0"></span>
                  <span>
                    <strong className="text-[#E0D7C6]">Janela de Atenção (5-15 dias)</strong>: Alerta preventivo para gerentes de infraestrutura de chaves públicas iniciarem renovação.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 bg-rose-500 rounded-full mt-1.5 flex-shrink-0"></span>
                  <span>
                    <strong className="text-[#E0D7C6]">Estado Crítico (0-4 dias)</strong>: Elevado risco de parada de sistemas devido à expiração iminente da validade da chave.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 bg-[#555550] rounded-full mt-1.5 flex-shrink-0"></span>
                  <span>
                    <strong className="text-[#E0D7C6]">GMT Obrigatório</strong>: O motor de criptografia converte e realiza todos os cálculos sob o padrão UTC/GMT.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      {/* Footer styled to represent a sophisticated status bar */}
      <footer className="bg-[#D4AF37] text-[#0A0A0B] py-4 px-6 md:px-12 mt-16 text-[9px] font-bold uppercase tracking-widest border-t border-[#2D2D2A] flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap space-x-6 justify-center md:justify-start">
          <span>Conexão: Segmento Seguro AES-256</span>
          <span className="hidden md:inline">•</span>
          <span>Status do Sistema: Excelente (OpenSSL Ativo)</span>
        </div>
        <div className="text-center md:text-right">
          ICP-Brasil Compliance Engine © 2026 Sentinel Private Banking
        </div>
      </footer>
    </div>
  );
}
