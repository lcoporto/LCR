export interface MonitoredCRL {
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

export interface ExecutionLog {
  id: string;
  timestamp: string;      // data_hora
  filename: string;       // arquivo
  result: string;         // resultado
  status: string;         // status
}

export interface KPIStats {
  totalMonitored: number;
  totalExpired: number;
  totalAlert: number;     // Crítico + Atenção (<= 15 dias)
  averageValidityDays: number;
}
