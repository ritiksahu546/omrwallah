# Archived Physical OMR Scanner (V22)

Archived on V23 Phase 1 transformation per owner directive to completely remove physical OMR camera & image scanning from the active application while preserving useful algorithms for reference.

## Archived Files
- `ScanOMRPage.tsx`: Former `/scan` page containing live camera capture, uploaded photo preview, manual 4-corner perspective adjustment UI, darkness threshold calibration, and verification grid.
- `omrImageProcessor.ts`: Former client-side HTML5 Canvas optical image processing pipeline (bilateral/grayscale luminance thresholding, fiducial corner registration detection, perspective warp homography, bubble fill-ratio scoring).

## Status
- Excluded from `src/`, Vite bundling, and `tsconfig.json`.
- Zero active routes, links, camera permissions, or analytics events reference these files.
- All other OMR capabilities (OMR Creator, A4 PDF vector generator, `omrLayoutEngine.ts`, Code 128 barcode & QR generator, static PDF templates, Online Digital OMR Practice, answer keys, digital scorecards) remain fully active.
