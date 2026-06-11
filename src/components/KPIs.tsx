import React from "react";
import { ShieldCheck, ShieldAlert, FileText, CalendarClock } from "lucide-react";
import { MonitoredCRL, KPIStats } from "../types";
import { motion } from "motion/react";

interface KPIsProps {
  crls: MonitoredCRL[];
}

export default function KPIs({ crls }: KPIsProps) {
  // Statistics calculation
  const totalMonitored = crls.length;
  const totalExpired = crls.filter(c => c.status === "Expirado").length;
  const totalAlertOfAnyType = crls.filter(c => c.status === "Crítico" || c.status === "Atenção").length;
  
  // Average validity days for valid (non-expired) lists
  const validCrls = crls.filter(c => c.remainingDays >= 0);
  const averageValidityDays = validCrls.length > 0
    ? Math.round(validCrls.reduce((sum, c) => sum + c.remainingDays, 0) / validCrls.length)
    : 0;

  const cardVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: (i: number) => ({
      opacity: 1, 
      y: 0,
      transition: { delay: i * 0.1, duration: 0.3, ease: "easeOut" }
    })
  };

  const statsList = [
    {
      title: "LCRs Monitoradas",
      value: totalMonitored,
      desc: "Total de listas em monitoramento",
      icon: <FileText className="w-5 h-5 text-[#D4AF37]" />,
      colorClass: "border-[#2D2D2A] bg-[#161618] text-[#E0D7C6]",
      valColor: "text-[#F4EFE6]"
    },
    {
      title: "LCRs Expiradas",
      value: totalExpired,
      desc: "Necessitam renovação imediata",
      icon: <ShieldAlert className="w-5 h-5 text-rose-500" />,
      colorClass: totalExpired > 0 
        ? "border-rose-950 bg-rose-950/20 text-rose-200" 
        : "border-[#2D2D2A] bg-[#161618] text-[#E0D7C6]",
      valColor: totalExpired > 0 ? "text-rose-400" : "text-[#F4EFE6]"
    },
    {
      title: "Próximas da Expiração",
      value: totalAlertOfAnyType,
      desc: "Restam menos de 15 dias para o vencimento",
      icon: <CalendarClock className="w-5 h-5 text-[#D4AF37]" />,
      colorClass: totalAlertOfAnyType > 0 
        ? "border-amber-950 bg-[#1e1a0f] text-amber-200" 
        : "border-[#2D2D2A] bg-[#161618] text-[#E0D7C6]",
      valColor: totalAlertOfAnyType > 0 ? "text-amber-400" : "text-[#F4EFE6]"
    },
    {
      title: "Tempo Médio de Validade",
      value: `${averageValidityDays} dias`,
      desc: "Média ponderada das LCRs ativas",
      icon: <ShieldCheck className="w-5 h-5 text-emerald-500" />,
      colorClass: "border-[#2D2D2A] bg-[#161618] text-[#E0D7C6]",
      valColor: "text-[#D4AF37]"
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      {statsList.map((stat, index) => (
        <motion.div
          key={stat.title}
          custom={index}
          initial="hidden"
          animate="visible"
          variants={cardVariants}
          id={`kpi-card-${index}`}
          className={`p-6 rounded-sm border flex flex-col justify-between shadow-lg transition-all duration-300 ${stat.colorClass}`}
        >
          <div className="flex items-start justify-between">
            <span className="text-[10px] uppercase tracking-[0.2em] text-[#888880] font-sans font-semibold">
              {stat.title}
            </span>
            <div className="p-2 bg-[#0F0F11] border border-[#2D2D2A] rounded-sm">
              {stat.icon}
            </div>
          </div>
          <div className="mt-4">
            <h3 className={`text-3xl font-light font-serif italic tracking-tight ${stat.valColor}`}>
              {stat.value}
            </h3>
            <p className="text-[10px] text-[#888880] mt-1.5 font-sans leading-relaxed">
              {stat.desc}
            </p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
