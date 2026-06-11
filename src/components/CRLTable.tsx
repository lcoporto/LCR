import React, { useState } from "react";
import { MonitoredCRL } from "../types";
import { 
  Search, ShieldCheck, ShieldAlert, AlertTriangle, AlertCircle, Trash2, 
  Download, FileSpreadsheet, FileJson, FileText, Ban, RefreshCw 
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface CRLTableProps {
  crls: MonitoredCRL[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onResetSeed: () => void;
  onUpdateDaily: () => void;
  isUpdating: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function CRLTable({ crls, onDelete, onClearAll, onResetSeed, onUpdateDaily, isUpdating, selectedId, onSelect }: CRLTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("Todos");

  // Filter lists
  const filteredCrls = crls.filter(item => {
    const matchesSearch = 
      item.filename.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.cn.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.o.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === "Todos" || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Calculate file sizes in readable format
  const formatBytes = (bytes: number) => {
    if (bytes === 0 || !bytes) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Helper to format date strings cleanly to Portuguese layout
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
  const getStatusBadge = (status: MonitoredCRL["status"]) => {
    switch (status) {
      case "OK":
        return (
          <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold bg-emerald-950/20 text-emerald-405 border border-emerald-900/60 flex items-center gap-1 w-fit uppercase tracking-wider">
            <ShieldCheck className="w-3 h-3" /> OK (&gt; 15d)
          </span>
        );
      case "Atenção":
        return (
          <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold bg-amber-950/20 text-amber-405 border border-amber-900/60 flex items-center gap-1 w-fit uppercase tracking-wider">
            <AlertTriangle className="w-3 h-3" /> Atenção (5-15d)
          </span>
        );
      case "Crítico":
        return (
          <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold bg-rose-950/20 text-rose-405 border border-rose-900/60 flex items-center gap-1 w-fit uppercase tracking-wider">
            <AlertCircle className="w-3 h-3" /> Crítico (0-4d)
          </span>
        );
      case "Expirado":
        return (
          <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold bg-[#161618] text-[#888880] border border-[#2D2D2A] flex items-center gap-1 w-fit uppercase tracking-wider">
            <Ban className="w-3 h-3" /> Expirada
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold bg-rose-950/20 text-rose-350 border border-rose-900/60 flex items-center gap-1 w-fit uppercase tracking-wider">
            Inválida
          </span>
        );
    }
  };

  const getRemainingDaysDisplay = (days: number, status: MonitoredCRL["status"]) => {
    if (status === "Inválida") {
      return (
        <div className="flex flex-col items-center">
          <span className="font-mono text-xs font-bold text-rose-450 uppercase">Arquivo Inválido</span>
          <span className="text-[9px] text-[#888880] font-sans uppercase tracking-[0.05em] mt-0.5">Leitura Falhou</span>
        </div>
      );
    }

    if (status === "Expirado" || days < 0) {
      return (
        <div className="flex flex-col items-center">
          <span className="font-mono text-sm font-bold text-rose-400">Expirada</span>
          <span className="text-[9px] text-rose-400/80 font-sans tracking-wide">Atrasada em {Math.abs(days)}d</span>
        </div>
      );
    }
    
    let color = "text-[#E0D7C6]";
    if (status === "Crítico") color = "text-rose-450 font-bold";
    else if (status === "Atenção") color = "text-amber-450 font-semibold";
    else if (status === "OK") color = "text-emerald-450 font-medium";

    return (
      <div className="flex flex-col items-center">
        <span className={`font-mono text-sm ${color}`}>{days} {days === 1 ? "dia" : "dias"}</span>
        <span className="text-[9px] text-[#888880] font-sans uppercase tracking-widest mt-0.5">restantes</span>
      </div>
    );
  };

  return (
    <div className="bg-[#0F0F11] rounded-sm border border-[#2D2D2A] shadow-lg overflow-hidden">
      {/* Search and control Header */}
      <div className="p-6 border-b border-[#2D2D2A] bg-[#0F0F11]/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold uppercase tracking-[0.2em] text-[#F4EFE6] font-display">Painel de Monitoramento</h3>
          <p className="text-xs text-[#888880] font-sans mt-1">
            Gerenciamento consolidado de listagens e conformidade criptográfica.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Export items drop */}
          <div className="bg-[#161618] rounded-sm border border-[#2D2D2A] flex items-center gap-1 p-1">
            <span className="text-[10px] uppercase tracking-widest text-[#888880] px-2 font-medium">Exportar:</span>
            <a
              id="btn-export-xlsx"
              href="/api/export/xlsx"
              className="px-2 py-1 rounded-sm text-[10px] font-bold text-[#E0D7C6] hover:text-[#D4AF37] hover:bg-[#0A0A0B] flex items-center gap-1 transition-all"
              title="Exportar para Excel"
            >
              <FileSpreadsheet className="w-3 h-3 text-[#D4AF37]" /> XLSX
            </a>
            <a
              id="btn-export-csv"
              href="/api/export/csv"
              className="px-2 py-1 rounded-sm text-[10px] font-bold text-[#E0D7C6] hover:text-[#D4AF37] hover:bg-[#0A0A0B] flex items-center gap-1 transition-all"
              title="Exportar para CSV"
            >
              <FileText className="w-3 h-3" /> CSV
            </a>
            <a
              id="btn-export-json"
              href="/api/export/json"
              className="px-2 py-1 rounded-sm text-[10px] font-bold text-[#E0D7C6] hover:text-[#D4AF37] hover:bg-[#0A0A0B] flex items-center gap-1 transition-all"
              title="Exportar para JSON"
            >
              <FileJson className="w-3 h-3" /> JSON
            </a>
          </div>

           <button
            id="btn-update-daily"
            onClick={onUpdateDaily}
            disabled={isUpdating}
            className="px-3 py-2 border border-amber-950/40 bg-amber-950/15 hover:bg-amber-950/30 text-amber-500 font-semibold rounded-sm text-[10px] flex items-center gap-1.5 transition-all cursor-pointer uppercase tracking-wider disabled:opacity-50"
            title="Atualizar prazos de validade e re-baixar as LCRs cadastradas por URL"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? "animate-spin" : ""}`} /> Atualizar Validades
          </button>

          <button
            id="btn-reset-seed"
            onClick={onResetSeed}
            className="px-3 py-2 border border-[#2D2D2A] bg-[#161618] text-[#E0D7C6] hover:border-[#D4AF37] font-semibold rounded-sm text-[10px] flex items-center gap-1.5 transition-all cursor-pointer uppercase tracking-wider"
            title="Sincronizar arquivos para testes rápidos"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? "animate-spin" : ""}`} /> Demonstração
          </button>

          <button
            id="btn-clear-all"
            onClick={onClearAll}
            className="px-3 py-2 border border-rose-950 bg-rose-950/25 hover:bg-rose-950/40 text-rose-450 font-semibold rounded-sm text-[10px] flex items-center gap-1.5 transition-all cursor-pointer uppercase tracking-wider"
          >
            <Trash2 className="w-3.5 h-3.5" /> Limpar Todos
          </button>
        </div>
      </div>

      {/* Filters Area */}
      <div className="p-4 bg-[#0A0A0B]/50 border-b border-[#2D2D2A] flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-[#888880]" />
          <input
            type="text"
            placeholder="Buscar por emissor, arquivo LCR ou organização..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#161618] border border-[#2D2D2A] focus:border-[#D4AF37] rounded-sm text-xs placeholder:text-[#555550] text-[#E0D7C6] focus:outline-hidden font-sans"
          />
        </div>

        {/* Status Filter */}
        <div className="flex bg-[#161618] border border-[#2D2D2A] p-1 rounded-sm self-start sm:self-auto">
          {["Todos", "OK", "Atenção", "Crítico", "Expirado"].map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-sm text-[10px] uppercase font-bold tracking-wider cursor-pointer transition-all ${
                statusFilter === status
                  ? "bg-[#D4AF37] text-[#0A0A0B] shadow-sm"
                  : "text-[#888880] hover:text-[#E0D7C6]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Grid Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#161618] text-[#888880] font-semibold text-[10px] border-b border-[#2D2D2A] uppercase tracking-widest font-sans">
              <th className="py-4 px-5">Arquivo / Tamanho</th>
              <th className="py-4 px-5">Emissor (CN)</th>
              <th className="py-4 px-5">Última Emissão</th>
              <th className="py-4 px-5">Próxima Atualização</th>
              <th className="py-4 px-5 text-center">Validade</th>
              <th className="py-4 px-5">Status</th>
              <th className="py-4 px-5 text-right">Controles</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2D2D2A]/80 text-[#E0D7C6] text-xs">
            <AnimatePresence initial={false}>
              {filteredCrls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#888880] font-sans">
                    Nenhuma Lista de Certificados Revogados (LCR) encontrada neste filtro.
                  </td>
                </tr>
              ) : (
                filteredCrls.map((item) => {
                  const isSelected = selectedId === item.id;
                  return (
                    <motion.tr
                      key={item.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, x: -15 }}
                      transition={{ duration: 0.15 }}
                      onClick={() => onSelect(item.id)}
                      className={`cursor-pointer transition-all ${
                        isSelected 
                          ? "bg-[#161618]/80 border-l-2 border-[#D4AF37]" 
                          : "hover:bg-[#161618]/30"
                      } font-sans`}
                    >
                      {/* Filename and size */}
                      <td className="py-4 px-5">
                        <div className="flex flex-col">
                          <span className={`font-mono font-bold max-w-[180px] truncate ${isSelected ? "text-[#D4AF37]" : "text-[#F4EFE6]"}`} title={item.filename}>
                            {item.filename}
                          </span>
                          <span className="text-[9px] text-[#888880] font-mono mt-0.5">
                            {formatBytes(item.fileSize)}
                          </span>
                        </div>
                      </td>

                      {/* Issuer CN / Org */}
                      <td className="py-4 px-5">
                        <div className="flex flex-col">
                          <span className="font-medium text-[#F4EFE6] max-w-[200px] truncate" title={item.cn}>
                            {item.cn}
                          </span>
                          <span className="text-[10px] text-[#888880] truncate max-w-[200px]" title={item.o}>
                            {item.o || "N/A"}
                          </span>
                        </div>
                      </td>

                      {/* Last Update */}
                      <td className="py-4 px-5">
                        <span className="text-[11px] text-[#888880] font-mono">
                          {formatDateBrazil(item.lastUpdate)}
                        </span>
                      </td>

                      {/* Next Update */}
                      <td className="py-4 px-5">
                        <span className="text-[11px] text-[#E0D7C6] font-mono font-medium">
                          {formatDateBrazil(item.nextUpdate)}
                        </span>
                      </td>

                      {/* Days left */}
                      <td className="py-4 px-5 text-center">
                        <div className="flex items-center justify-center">
                          {getRemainingDaysDisplay(item.remainingDays, item.status)}
                        </div>
                      </td>

                      {/* Visual Status badge */}
                      <td className="py-4 px-5">
                        {getStatusBadge(item.status)}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-5 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(item.id);
                          }}
                          className="p-1.5 rounded-sm text-[#888880] hover:text-rose-450 hover:bg-[#161618] transition-all cursor-pointer"
                          title="Remover do monitoramento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </motion.tr>
                  );
                })
              )}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      {/* Summary Footer */}
      <div className="bg-[#161618] p-4 border-t border-[#2D2D2A] flex flex-col sm:flex-row justify-between items-center gap-3">
        <span className="text-[11px] text-[#888880] font-sans">
          Em estrita conformidade com as diretrizes e resoluções do Comitê Gestor da ICP-Brasil.
        </span>
        <span className="text-[10px] font-bold text-[#D4AF37] font-mono bg-[#0F0F11] px-2.5 py-1 rounded-sm border border-[#2D2D2A]">
          Resultado: {filteredCrls.length} de {crls.length} Monitoradas
        </span>
      </div>
    </div>
  );
}
