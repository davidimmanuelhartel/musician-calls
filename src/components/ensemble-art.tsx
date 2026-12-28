import Image from 'next/image';

export function EnsembleArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="rehearsal-print">
        <Image
          src="/art/keys.svg"
          className="print-keys"
          width={340}
          height={190}
          alt=""
          loading="eager"
        />
        <Image
          src="/art/drum.svg"
          className="print-drum"
          width={400}
          height={340}
          alt=""
          loading="eager"
        />
        <Image
          src="/art/trombone.svg"
          className="print-brass"
          width={500}
          height={430}
          alt=""
          loading="eager"
        />
      </div>
      <div className="poster-stub">
        <span>tutti.</span>
        <span className="barcode" />
      </div>
    </div>
  );
}
