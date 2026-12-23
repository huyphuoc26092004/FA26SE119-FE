import { SuperDocEditor } from '@superdoc-dev/react';
import '@superdoc-dev/react/style.css';
import './wordDocumentEditor.css';

const telemetry = { enabled: false };
const zoom = { mode: 'fit-width', fitWidth: { max: 100, padding: 0 } } as const;

interface Props {
  word: Blob;
  title: string;
  height?: string | number;
  onError?: () => void;
}

/** Read-only view of a DOCX file (template thumbnail, live CV preview). */
export default function WordDocumentPreview({ word, title, height = '100%', onError }: Props) {
  return (
    <div aria-label={title} role="document" className="cv-word-preview h-full w-full bg-white">
      <SuperDocEditor document={word} documentMode="viewing" hideToolbar contained telemetry={telemetry} zoom={zoom}
        style={{ height, width: '100%', minWidth: 0 }} onContentError={onError} onException={onError} />
    </div>
  );
}
