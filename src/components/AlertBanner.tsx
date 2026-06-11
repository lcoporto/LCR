import React from "react";
import { MonitoredCRL } from "../types";
import { AlertCircle, ShieldAlert, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface AlertBannerProps {
  crls: MonitoredCRL[];
}

export default function AlertBanner({ crls }: AlertBannerProps) {
  // RF-08: Gerar alerta quando restarem menos de 15 dias, menos de 5 dias, ou a CRL estiver expirada
  const alertItems = crls.filter(item => item.remainingDays <= 15);

  if (alertItems.length === 0) return null;

  // Render a specific warning text for each item
  const getAlertMessage = (item: MonitoredCRL) => {
    if (item.status === "Expirado" || item.remainingDays < 0) {
      return `ALERTA CRÍTICO: Arquivo ${item.filename} está EXPIRADO (venceu há ${Math.abs(item.remainingDays)} dias)!`;
    } else if (item.remainingDays <= 4) {
      return `ALERTA EMERGENCIAL: Arquivo ${item.filename} expira em ${item.remainingDays} dias!`;
    } else {
      return `ALERTA: Arquivo ${item.filename} expira em ${item.remainingDays} dias.`;
    }
  };

  return (
    <div className="space-y-2 mb-6">
      <AnimatePresence>
        {alertItems.map((item) => {
          const isCritical = item.remainingDays <= 4;
          const bgClass = isCritical 
            ? "bg-rose-50 border-rose-250 text-rose-900" 
            : "bg-amber-50 border-amber-250 text-amber-900";
            
          const icon = isCritical 
            ? <ShieldAlert className="w-5 h-5 text-rose-600 flex-shrink-0 animate-pulse" />
            : <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />;

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`p-4 rounded-sm border flex items-center justify-between gap-3 shadow-lg ${
                isCritical 
                  ? "bg-[#1d1012] border-rose-950 text-rose-300" 
                  : "bg-[#1d150b] border-amber-950 text-amber-300"
              }`}
              id={`alert-banner-${item.id}`}
            >
              <div className="flex items-center gap-3">
                {icon}
                <span className="text-xs font-semibold font-sans tracking-wide">
                  {getAlertMessage(item)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[9px] font-bold px-2.5 py-1 rounded-sm border uppercase tracking-wider ${
                  isCritical 
                    ? "bg-[#0A0A0B] border-rose-900/60 text-rose-400" 
                    : "bg-[#0A0A0B] border-amber-900/60 text-amber-400"
                }`}>
                  {item.status}
                </span>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
