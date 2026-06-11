import React, { useState, useRef } from "react";
import { Upload, FileCode, CheckCircle, AlertTriangle, Loader2, Download } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface UploadZoneProps {
  onUploadSuccess: () => void;
}

export default function UploadZone({ onUploadSuccess }: UploadZoneProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{
    successCount: number;
    failedCount: number;
    details: Array<{ filename: string; success: boolean; message?: string }>;
  } | null>(null);
  const [webUrl, setWebUrl] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const processFiles = async (files: FileList) => {
    if (files.length === 0) return;
    
    setIsUploading(true);
    setUploadResult(null);

    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      // Validate 500MB limit (RNF-01)
      if (files[i].size > 500 * 1024 * 1024) {
        alert(`O arquivo ${files[i].name} excede o limite máximo de 500 MB.`);
        setIsUploading(false);
        return;
      }
      formData.append("files", files[i]);
    }

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Erro no servidor ao processar upload.");
      }

      const data = await response.json();
      
      const successItems = data.success || [];
      const failedItems = data.failed || [];

      const uploadReport = {
        successCount: successItems.length,
        failedCount: failedItems.length,
        details: [
          ...successItems.map((item: any) => ({ filename: item.filename, success: true })),
          ...failedItems.map((item: any) => ({ filename: item.filename, success: false, message: item.error }))
        ]
      };

      setUploadResult(uploadReport);
      onUploadSuccess(); // Trigger database refresh
    } catch (err: any) {
      setUploadResult({
        successCount: 0,
        failedCount: files.length,
        details: Array.from(files).map(f => ({
          filename: f.name,
          success: false,
          message: err.message || "Erro de conexão com o servidor."
        }))
      });
    } finally {
      setIsUploading(false);
      setIsDragActive(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webUrl.trim()) return;

    setIsUploading(true);
    setUploadResult(null);

    try {
      const response = await fetch("/api/upload-url", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url: webUrl.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao baixar arquivo da URL informada.");
      }

      setUploadResult({
        successCount: 1,
        failedCount: 0,
        details: [
          { filename: data.item?.filename || "Arquivo via URL", success: true }
        ]
      });
      setWebUrl("");
      onUploadSuccess();
    } catch (err: any) {
      setUploadResult({
        successCount: 0,
        failedCount: 1,
        details: [
          { filename: "Endereço Web", success: false, message: err.message || "Erro desconhecido." }
        ]
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="bg-[#0F0F11] rounded-sm border border-[#2D2D2A] p-6 shadow-xs mb-6">
      <div className="flex flex-col gap-4 mb-5 pb-3 border-b border-[#2D2D2A]/80">
        <div>
          <h2 className="text-base font-semibold uppercase tracking-[0.2em] text-[#F4EFE6] font-display">Carregar Arquivos LCR (CRL)</h2>
          <p className="text-xs text-[#888880] font-sans mt-1">
            Formatos PEM e DER (ICP-Brasil). Limite de 500 MB por lote.
          </p>
        </div>

        {/* Demo CRL Download Box */}
        <div className="flex flex-col gap-2 bg-[#161618] p-3 rounded-sm border border-[#2D2D2A]">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#888880] flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" /> Baixar Arquivos de Teste:
          </span>
          <div className="grid grid-cols-3 gap-1.5 mt-1">
            <a
              href="/api/samples/valido"
              download
              className="text-[10px] bg-[#0F0F11] text-emerald-450 border border-emerald-950/60 hover:border-emerald-700/80 px-2 py-2 rounded-sm text-center transition-all font-mono font-medium truncate"
              title="Download CRL Válida (LCR em conformidade)"
            >
              valido.crl
            </a>
            <a
              href="/api/samples/atencao"
              download
              className="text-[10px] bg-[#0F0F11] text-amber-450 border border-amber-950/60 hover:border-amber-700/80 px-2 py-2 rounded-sm text-center transition-all font-mono font-medium truncate"
              title="Download CRL Atenção (Aviso Prévio)"
            >
              atencao.crl
            </a>
            <a
              href="/api/samples/critico"
              download
              className="text-[10px] bg-[#0F0F11] text-rose-450 border border-rose-950/60 hover:border-rose-700/80 px-2 py-2 rounded-sm text-center transition-all font-mono font-medium truncate"
              title="Download CRL Crítica (Renovação Emergencial)"
            >
              critico.crl
            </a>
          </div>
        </div>

        {/* Web URL Fetcher Form */}
        <div className="flex flex-col gap-2 bg-[#161618] p-3 rounded-sm border border-[#2D2D2A]">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#888880] flex items-center gap-1.5">
            🌍 Monitorar por Endereço Web:
          </span>
          <form onSubmit={handleUrlSubmit} className="flex gap-1.5 mt-1">
            <input
              id="crl-web-url-input"
              type="url"
              required
              placeholder="https://exemplo.com/diretorio/autoridade.crl"
              value={webUrl}
              onChange={(e) => setWebUrl(e.target.value)}
              disabled={isUploading}
              className="flex-1 bg-[#0F0F11] border border-[#3D3D3A] rounded-sm px-2.5 py-1.5 text-xs text-[#E0D7C6] placeholder-[#555550] focus:outline-hidden focus:border-[#D4AF37] transition-all font-mono"
            />
            <button
              id="btn-fetch-crl-url"
              type="submit"
              disabled={isUploading || !webUrl.trim()}
              className="bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 hover:border-[#D4AF37]/70 text-[#E0D7C6] disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 rounded-sm text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer flex-shrink-0"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin text-[#D4AF37]" /> Buscando...
                </>
              ) : (
                "Buscar LCR"
              )}
            </button>
          </form>
          <span className="text-[9px] text-[#555550] leading-normal font-sans">
            Insira uma URL direta para baixar e monitorar a LCR. O servidor processa sua assinatura ICP-Brasil.
          </span>
        </div>
      </div>

      <div
        id="drop-zone"
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileInput}
        className={`relative border-2 border-dashed rounded-sm p-8 cursor-pointer text-center transition-all duration-300 flex flex-col items-center justify-center min-h-[170px] ${
          isDragActive
            ? "border-[#D4AF37] bg-[#161618]/80 scale-[1.01]"
            : "border-[#3D3D3A] hover:border-[#D4AF37]/50 bg-[#161618]/30"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          id="crl-file-file-input"
          multiple
          accept=".crl,.pem,.der"
          onChange={handleFileChange}
          className="hidden"
        />

        {isUploading ? (
          <div className="flex flex-col items-center">
            <Loader2 className="w-8 h-8 text-[#D4AF37] animate-spin" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#F4EFE6] font-sans">
              Decodificando assinatura OpenSSL...
            </p>
            <p className="text-[10px] text-[#888880] mt-1 font-sans">
              Aguardando leitura de metadados ICP-Brasil
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div className="p-3 bg-[#0F0F11] border border-[#2D2D2A] text-[#D4AF37] rounded-sm mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-[#E0D7C6] font-sans">
              Arraste arquivos de lote aqui, ou{" "}
              <span className="text-[#D4AF37] hover:underline">procurar</span>
            </p>
            <p className="text-[10px] text-[#888880] mt-2 font-sans">
              Processamento determinístico seguro de assinaturas CRL.
            </p>
          </div>
        )}
      </div>

      {/* Upload Feedback Section */}
      <AnimatePresence>
        {uploadResult && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-4 border-t border-[#2D2D2A] pt-4"
          >
            <div className="flex items-center gap-2 mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E0D7C6] font-sans">Status por Arquivo</h3>
              <div className="flex gap-1.5 ml-auto">
                {uploadResult.successCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] bg-emerald-950/30 text-emerald-400 rounded-sm font-medium border border-emerald-900/60 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> {uploadResult.successCount} OK
                  </span>
                )}
                {uploadResult.failedCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] bg-rose-950/30 text-rose-400 rounded-sm font-medium border border-rose-900/60 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {uploadResult.failedCount} Falhou
                  </span>
                )}
              </div>
            </div>

            <div className="max-h-[140px] overflow-y-auto space-y-1.5 pr-1">
              {uploadResult.details.map((detail, idx) => (
                <div
                  key={`${detail.filename}-${idx}`}
                  className={`flex items-center justify-between p-2 rounded-sm border text-[11px] ${
                    detail.success
                      ? "bg-emerald-950/10 border-emerald-950/40 text-emerald-300"
                      : "bg-rose-950/10 border-rose-950/40 text-rose-300"
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden mr-2">
                    <FileCode className={`w-3.5 h-3.5 flex-shrink-0 ${detail.success ? "text-emerald-400" : "text-rose-400"}`} />
                    <span className="font-mono truncate">{detail.filename}</span>
                  </div>
                  {detail.success ? (
                    <span className="text-emerald-400 font-semibold uppercase text-[9px] flex-shrink-0">Carregado</span>
                  ) : (
                    <span className="text-rose-400 font-medium truncate max-w-[50%] text-[10px]" title={detail.message}>
                      {detail.message || "Erro"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
