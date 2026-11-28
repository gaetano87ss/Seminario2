/**
 * Stemma ufficiale del Seminario Interdiocesano Regina Apostolorum.
 * L'immagine è in /icons/logo-seminario.png (generata dallo stemma originale).
 * Il percorso è costruito a runtime: così Next non lo riscrive durante la build.
 */
const LOGO = "/icons/" + "logo-seminario" + ".png";

export function Crest({ size = 48, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={LOGO}
      width={size}
      height={size}
      alt="Stemma del Seminario Interdiocesano Regina Apostolorum"
      className={className}
      style={{ objectFit: "contain" }}
      loading="eager"
      decoding="async"
    />
  );
}
