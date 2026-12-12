import { getCloudPreviewKind } from '../../../common/cloud/googleDrive.js';

export default function CloudMediaPreview({ url, mimeType, name, maxHeight, onError }: {
  url: string;
  mimeType: string;
  name: string;
  maxHeight: string;
  onError: () => void;
}) {
  const kind = getCloudPreviewKind(mimeType);
  if (kind === 'image') return <img src={url} alt={name} style={{ display: 'block', width: '100%', maxHeight, objectFit: 'contain' }} onError={onError} />;
  // eslint-disable-next-line jsx-a11y/media-has-caption
  if (kind === 'audio') return <audio src={url} controls preload="metadata" style={{ width: '100%' }} onError={onError} />;
  // eslint-disable-next-line jsx-a11y/media-has-caption
  if (kind === 'video') return <video src={url} controls preload="metadata" style={{ width: '100%', maxHeight }} onError={onError} />;
  return null;
}
