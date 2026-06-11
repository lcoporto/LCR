import React from "react";
import { ExecutionLog } from "../types";
import { ListRestart, Terminal, ShieldAlert, CheckCircle, Flame, Ban, Trash2 } from "lucide-react";

interface SystemLogsProps {
  logs: ExecutionLog[];
  onClearLogs: () => void;
}

export default function SystemLogs({ logs, onClearLogs }: SystemLogsProps) {
  const getLogStatusIcon = (status: string) => {
    switch (status) {
      case "OK":
        return <CheckCircle className="w-4.5 h-4.5 text-emerald-500" />;
      case "Atenção":
        return <ShieldAlert className="w-4.5 h-4.5 text-amber-500" />;
      case "Crítico":
        return <Flame className="w-4.5 h-4.5 text-rose-500" />;
      case "Expirado":
        return <Ban className="w-4.5 h-4.5 text-slate-500" />;
      default:
        return <ShieldAlert className="w-4.5 h-4.5 text-rose-500" />;
    }
  };

  const formatDateString = (isoStr: string) => {
    try {
      const date = new Date(isoStr);
      if (isNaN(date.getTime())) return isoStr;
      
      const pad = (n: number) => String(n).padStart(2, "0");
      const d = pad(date.getDate());
      const m = pad(date.getMonth() + 1);
      const y = date.getFullYear();
      const h = pad(date.getHours());
      const min = pad(date.getMinutes());
      const s = pad(date.getSeconds());
      
      return `${d}/${m}/${y} ${h}:${min}:${s}`;
    } catch (e) {
      return isoStr;
    }
  };

  return (
    <div className="bg-[#0F0F11] rounded-sm border border-[#2D2D2A] p-6 mb-6 shadow-xs">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#2D2D2A]">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#161618] border border-[#2D2D2A] rounded-sm text-[#D4AF37]">
            <Terminal className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold uppercase tracking-[0.2em] text-[#F4EFE6] font-display text-xs">Registros de Execução e Auditoria</h3>
            <p className="text-[10px] text-[#888880] font-sans mt-0.5">Logs de processamento de auditoria e chamadas OpenSSL.</p>
          </div>
        </div>

        {logs.length > 0 && (
          <button
            onClick={onClearLogs}
            className="text-[10px] text-rose-450 hover:text-rose-400 font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer hover:bg-rose-950/20 border border-[#2D2D2A]/60 hover:border-rose-950 px-2.5 py-1.5 rounded-sm transition-all animate-none"
          >
            <Trash2 className="w-3.5 h-3.5" /> Limpar
          </button>
        )}
      </div>

      <div className="max-h-[220px] overflow-y-auto rounded-sm border border-[#2D2D2A] bg-[#0A0A0B]/80">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#888880] font-sans italic">
            Nenhum registro de auditoria gerado ainda neste painel.
          </div>
        ) : (
          <table className="w-full text-left text-[11px] border-collapse font-mono">
            <thead>
              <tr className="bg-[#161618] text-[#888880] border-b border-[#2D2D2A] font-sans font-bold tracking-widest text-[9px] uppercase">
                <th className="py-2.5 px-4 font-normal">Data / Hora</th>
                <th className="py-2.5 px-4 font-normal">Arquivo da LCR</th>
                <th className="py-2.5 px-4 font-normal">Resultado</th>
                <th className="py-2.5 px-4 font-normal">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2D2D2A]/60 text-[11px] text-[#E0D7C6]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#161618]/30 transition-colors">
                  <td className="py-2 px-4 whitespace-nowrap text-[#555550]">
                    {formatDateString(log.timestamp)}
                  </td>
                  <td className="py-2 px-4 font-bold text-[#F4EFE6] max-w-[120px] truncate" title={log.filename}>
                    {log.filename}
                  </td>
                  <td className="py-2 px-4 whitespace-pre-wrap max-w-xs text-[#888880]" title={log.result}>
                    {log.result}
                  </td>
                  <td className="py-2 px-4">
                    <div className="flex items-center gap-1.5">
                      {getLogStatusIcon(log.status)}
                      <span className="font-semibold uppercase tracking-wider text-[9px] text-[#E0D7C6]">{log.status}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
