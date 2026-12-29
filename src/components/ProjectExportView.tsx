import { useState } from 'react';
import { Download, Copy, Check, Terminal, FileCode2 } from 'lucide-react';
import { Language } from '../types/truckaid';
import { t } from '../utils/i18n';
import {
  EXPORTED_PROJECT_FILES,
  generateBashBootstrapScript,
  generateNodeBootstrapScript,
  downloadTextFile,
} from '../utils/projectExport';

interface ProjectExportViewProps {
  language: Language;
}

export function ProjectExportView({ language }: ProjectExportViewProps) {
  const copy = t(language);
  const [selectedPath, setSelectedPath] = useState(EXPORTED_PROJECT_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [downloadedLabel, setDownloadedLabel] = useState<string | null>(null);

  const selectedFile =
    EXPORTED_PROJECT_FILES.find((f) => f.path === selectedPath) ?? EXPORTED_PROJECT_FILES[0];

  const handleCopy = async (path: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      setCopiedPath(null);
    }
  };

  const handleDownloadBash = () => {
    downloadTextFile('setup-truckaid.sh', generateBashBootstrapScript(), 'text/x-shellscript');
    setDownloadedLabel('setup-truckaid.sh');
    setTimeout(() => setDownloadedLabel(null), 3000);
  };

  const handleDownloadNode = () => {
    downloadTextFile('setup-truckaid.mjs', generateNodeBootstrapScript(), 'application/javascript');
    setDownloadedLabel('setup-truckaid.mjs');
    setTimeout(() => setDownloadedLabel(null), 3000);
  };

  return (
    <div className="space-y-6" data-testid="project-export-view">
      {/* Header + Download Scripts */}
      <div className="surface-3d rounded-2xl p-6">
        <h2 className="text-2xl font-bold text-white">{copy.exportTitle}</h2>
        <p className="mt-2 max-w-3xl text-sm text-[#9AA4B5]">{copy.exportSubtitle}</p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadBash}
            className="btn-3d-amber inline-flex items-center gap-2 rounded-lg px-5 py-3 text-xs font-bold whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>{copy.downloadBash}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadNode}
            className="btn-3d-steel inline-flex items-center gap-2 rounded-lg px-5 py-3 text-xs font-bold whitespace-nowrap"
          >
            <Terminal className="h-4 w-4 text-[#F5B800]" />
            <span>{copy.downloadNode}</span>
          </button>

          {downloadedLabel && (
            <span className="text-xs font-semibold text-[#4ADE80]">
              {language === 'ar'
                ? `تم تنزيل ${downloadedLabel} بنجاح`
                : `Downloaded ${downloadedLabel}`}
            </span>
          )}
        </div>

        {/* One-command instructions */}
        <div
          className="mt-5 grid gap-3 rounded-xl border border-[#272D38] bg-[#0C0F14] p-4 font-mono text-xs text-[#E2E8F0] sm:grid-cols-2"
          dir="ltr"
        >
          <div>
            <div className="mb-1 text-[11px] font-semibold text-[#F5B800]">
              Option A — Linux / macOS (Bash)
            </div>
            <pre className="overflow-x-auto text-[11px] leading-relaxed text-[#CBD5E1]">
{`bash setup-truckaid.sh truckaid-global
cd truckaid-global
cp .env.example .env.local
npm install
docker compose up -d
npm run dev`}
            </pre>
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold text-[#F5B800]">
              Option B — Windows / macOS / Linux (Node.js)
            </div>
            <pre className="overflow-x-auto text-[11px] leading-relaxed text-[#CBD5E1]">
{`node setup-truckaid.mjs truckaid-global
cd truckaid-global
cp .env.example .env.local
npm install
docker compose up -d
npm run dev`}
            </pre>
          </div>
        </div>
      </div>

      {/* Interactive Code Explorer */}
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        <aside className="surface-3d rounded-2xl p-3">
          <div className="px-2 pb-2 text-xs font-bold text-[#9AA4B5]">
            {language === 'ar' ? 'هيكل ملفات المشروع' : 'Project File Tree'}
          </div>
          <div className="space-y-1">
            {EXPORTED_PROJECT_FILES.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start font-mono text-xs transition-colors ${
                  selectedPath === file.path
                    ? 'bg-[#F5B800] font-bold text-[#0B0D10]'
                    : 'text-[#CBD5E1] hover:bg-white/5'
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate" dir="ltr">
                  {file.path}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="surface-3d flex flex-col overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272D38] px-5 py-3">
            <div>
              <div className="font-mono text-sm font-bold text-[#F5B800]" dir="ltr">
                {selectedFile.path}
              </div>
              <p className="mt-0.5 text-xs text-[#9AA4B5]">
                {language === 'ar' ? selectedFile.descriptionAr : selectedFile.descriptionEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(selectedFile.path, selectedFile.content)}
              className="btn-3d-steel inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              {copiedPath === selectedFile.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                  <span>{copy.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copy.copyFile}</span>
                </>
              )}
            </button>
          </div>
          <pre
            className="max-h-[540px] flex-1 overflow-auto bg-[#0A0D11] p-5 font-mono text-[12px] leading-relaxed text-[#E2E8F0]"
            dir="ltr"
          >
            <code>{selectedFile.content}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
