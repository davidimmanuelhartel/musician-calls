# Tutti artwork

The 20 instrument drawings in `public/art` were constructed directly from SVG geometry for Tutti. The homepage layers the keyboard, trombone and drum over a paper collage in `public/art/paper.svg`. The paper edge, staff fragments, record grooves and halftone were drawn from SVG geometry for Tutti. The only other texture is the existing procedural grain. No portraits, sampled photos or external artwork are used in the collage. The assets are stylized symbols, not fingering or construction diagrams.

The catalogue is in `src/lib/instrument-art.ts`. Violin and viola share a drawing, as do drums and percussion. The upright brass family shares a drawing for tuba, euphonium, tenor horn and baritone horn. Other and unrecognized instruments use the CSS record. The test in `tests/instrument-art.test.ts` checks the mapping against the instrument list and local files.

## Previous assets

The former trio and trombone PNGs matched files in the original workspace's generated image folder byte for byte. That match alone does not establish licensing or rights clearance. Both were removed from the current public assets. They remain in Git history.

| Former file | SHA-256 |
| --- | --- |
| trio.png | 5491b0cc5fee6180aade3147172684580fd6bbdfa514f6ce1b51c072585b6783 |
| trombone.png | ba7e941e79b4cc310c8d7c2c7eb084621fd85de80100d246dbb8bacf58685ef1 |
