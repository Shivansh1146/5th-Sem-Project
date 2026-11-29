import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Loader2 } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { getDocumentContent, downloadDocument } from '@/services/api';
import { formatBytes, formatDate } from '@/lib/utils';
import { useToast } from '@/components/common/Toast';

interface DocumentViewerDialogProps {
  documentId: string | null;
  initialTitle?: string;
  initialPage?: number;
  onClose: () => void;
}

export function DocumentViewerDialog({
  documentId,
  initialTitle,
  initialPage,
  onClose,
}: DocumentViewerDialogProps) {
  const { toast } = useToast();

  const { data: doc, isLoading, isError, error } = useQuery({
    queryKey: ['document-content', documentId],
    queryFn: () => getDocumentContent(documentId!),
    enabled: !!documentId,
  });

  const handleDownload = async () => {
    if (!doc) return;
    try {
      await downloadDocument(doc.id, doc.name);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to download document', 'error');
    }
  };

  return (
    <Dialog open={!!documentId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={doc?.name || initialTitle || 'Document Preview'}
        description={
          doc
            ? `${doc.category} · ${doc.department}${doc.semester ? ` · Semester ${doc.semester}` : ''} · ${formatBytes(doc.size)}`
            : 'Loading document details…'
        }
        className="max-w-3xl max-h-[85vh] flex flex-col"
      >
        {isLoading ? (
          <div className="flex items-center justify-center py-12 gap-2 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading document content…
          </div>
        ) : isError ? (
          <div className="py-8 text-center text-sm text-red-500">
            {error instanceof Error ? error.message : 'Unable to load document content.'}
          </div>
        ) : doc ? (
          <div className="flex flex-col gap-3 min-h-0 flex-1 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-color)]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">{doc.category}</Badge>
                <Badge variant="default">{doc.department}</Badge>
                {doc.pageCount && (
                  <span className="text-xs text-[var(--text-muted)]">
                    {doc.pageCount} page{doc.pageCount > 1 ? 's' : ''}
                  </span>
                )}
                <span className="text-xs text-[var(--text-muted)]">
                  Uploaded {formatDate(doc.uploadDate)}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="h-3.5 w-3.5" />
                Download Original
              </Button>
            </div>

            <div className="overflow-y-auto space-y-4 pr-1 max-h-[55vh]">
              {doc.pages && doc.pages.length > 0 ? (
                doc.pages.map((page) => (
                  <div
                    key={page.num}
                    className={`rounded-xl border p-4 bg-[var(--bg-muted)] ${
                      initialPage === page.num
                        ? 'border-indigo-500 ring-1 ring-indigo-500/40'
                        : 'border-[var(--border-color)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] mb-2">
                      <FileText className="h-3.5 w-3.5" />
                      Page {page.num}
                    </div>
                    <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                      {page.text || '(No text extracted on this page)'}
                    </p>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-[var(--border-color)] p-4 bg-[var(--bg-muted)]">
                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {doc.extractedText || 'No text content available.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
