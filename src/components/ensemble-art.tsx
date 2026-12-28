import Image from 'next/image';

export function EnsembleArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <Image
        src="/art/trio.png"
        width={720}
        height={720}
        sizes="(max-width:760px) 95vw, 540px"
        priority
        alt=""
      />
      <div className="poster-stub">
        <span>tutti.</span>
        <span className="barcode" />
      </div>
    </div>
  );
}
