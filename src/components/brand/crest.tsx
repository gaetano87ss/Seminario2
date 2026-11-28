/**
 * Stemma ufficiale del Seminario Interdiocesano Regina Apostolorum.
 * L'immagine è in /public/icons/logo-seminario.png (generata dallo stemma originale).
 */
export function Crest({ size = 48, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/logo-seminario.png"
      width={size}
      height={size}
      alt="Stemma del Seminario Interdiocesano Regina Apostolorum"
      className={className}
      style={{ objectFit: "contain" }}
    />
  );
}
