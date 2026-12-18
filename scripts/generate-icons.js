import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const publicDir = path.join(process.cwd(), 'public');
const iconsDir = path.join(publicDir, 'icons');
const wellKnownDir = path.join(publicDir, '.well-known');

if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir, { recursive: true });
if (!fs.existsSync(wellKnownDir)) fs.mkdirSync(wellKnownDir, { recursive: true });

// 1. Standard SVG Icon (512x512)
const standardSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0e1f2c"/>
      <stop offset="50%" stop-color="#09141d"/>
      <stop offset="100%" stop-color="#050a0f"/>
    </linearGradient>
    
    <linearGradient id="dropGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2dd4bf"/>
      <stop offset="50%" stop-color="#0d9488"/>
      <stop offset="100%" stop-color="#047857"/>
    </linearGradient>

    <linearGradient id="pulseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#34d399"/>
    </linearGradient>

    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="12" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>

    <filter id="softShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="16" stdDeviation="20" flood-color="#000000" flood-opacity="0.6"/>
    </filter>
  </defs>

  <!-- Background with subtle border -->
  <rect width="512" height="512" rx="112" fill="url(#bgGrad)"/>
  <rect x="2" y="2" width="508" height="508" rx="110" fill="none" stroke="#14b8a6" stroke-opacity="0.25" stroke-width="4"/>

  <!-- Subtle Radial Glow behind drop -->
  <circle cx="256" cy="270" r="160" fill="#0d9488" opacity="0.18" filter="blur(30px)"/>

  <!-- Main Droplet Group -->
  <g filter="url(#softShadow)">
    <!-- Teardrop shape: centered, elegant medical diabetes droplet -->
    <path d="M256,92 C256,92 144,242 144,324 C144,386 194,436 256,436 C318,436 368,386 368,324 C368,242 256,92 256,92 Z"
          fill="url(#dropGrad)"/>
          
    <!-- Droplet specular highlight reflection -->
    <path d="M210,180 C230,135 250,115 250,115 C250,115 175,230 175,305 C175,340 188,370 210,390 C190,370 180,342 180,312 C180,250 210,180 210,180 Z"
          fill="#ffffff" opacity="0.32"/>
  </g>

  <!-- Pulse / ECG Heartbeat Line inside droplet with glow -->
  <g filter="url(#glow)">
    <path d="M 182 328 L 216 328 L 232 284 L 254 366 L 274 306 L 290 336 L 302 328 L 330 328"
          fill="none"
          stroke="url(#pulseGrad)"
          stroke-width="13"
          stroke-linecap="round"
          stroke-linejoin="round"/>
  </g>

  <!-- Glucose molecule sparkle / star top right -->
  <g transform="translate(325, 140) scale(0.75)" filter="url(#glow)">
    <path d="M 0,-30 Q 0,0 30,0 Q 0,0 0,30 Q 0,0 -30,0 Q 0,0 0,-30 Z" fill="#38bdf8"/>
    <circle cx="0" cy="0" r="5" fill="#ffffff"/>
  </g>

  <!-- Small secondary sparkle -->
  <g transform="translate(160, 210) scale(0.4)" filter="url(#glow)">
    <path d="M 0,-30 Q 0,0 30,0 Q 0,0 0,30 Q 0,0 -30,0 Q 0,0 0,-30 Z" fill="#34d399"/>
  </g>
</svg>`;

// 2. Maskable SVG Icon (Safe zone inside 80% circle, i.e. r=204, center=256)
// Android adaptive icons clip with various shapes, so background is full-bleed and content is scaled down to 76%
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGradM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0e1f2c"/>
      <stop offset="50%" stop-color="#09141d"/>
      <stop offset="100%" stop-color="#050a0f"/>
    </linearGradient>
    
    <linearGradient id="dropGradM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2dd4bf"/>
      <stop offset="50%" stop-color="#0d9488"/>
      <stop offset="100%" stop-color="#047857"/>
    </linearGradient>

    <linearGradient id="pulseGradM" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#34d399"/>
    </linearGradient>

    <filter id="glowM" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="10" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>

    <filter id="softShadowM" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#000000" flood-opacity="0.6"/>
    </filter>
  </defs>

  <!-- Full-bleed background with no rounded corners (Android handles mask) -->
  <rect width="512" height="512" fill="url(#bgGradM)"/>
  
  <!-- Scaled content inside safe zone (0.76 scale centered at 256, 256) -->
  <g transform="translate(256, 260) scale(0.76) translate(-256, -260)">
    <!-- Subtle Radial Glow behind drop -->
    <circle cx="256" cy="270" r="160" fill="#0d9488" opacity="0.22" filter="blur(30px)"/>

    <!-- Main Droplet Group -->
    <g filter="url(#softShadowM)">
      <path d="M256,92 C256,92 144,242 144,324 C144,386 194,436 256,436 C318,436 368,386 368,324 C368,242 256,92 256,92 Z"
            fill="url(#dropGradM)"/>
            
      <path d="M210,180 C230,135 250,115 250,115 C250,115 175,230 175,305 C175,340 188,370 210,390 C190,370 180,342 180,312 C180,250 210,180 210,180 Z"
            fill="#ffffff" opacity="0.32"/>
    </g>

    <!-- Pulse ECG Line inside droplet -->
    <g filter="url(#glowM)">
      <path d="M 182 328 L 216 328 L 232 284 L 254 366 L 274 306 L 290 336 L 302 328 L 330 328"
            fill="none"
            stroke="url(#pulseGradM)"
            stroke-width="14"
            stroke-linecap="round"
            stroke-linejoin="round"/>
    </g>

    <!-- Sparkles -->
    <g transform="translate(325, 140) scale(0.75)" filter="url(#glowM)">
      <path d="M 0,-30 Q 0,0 30,0 Q 0,0 0,30 Q 0,0 -30,0 Q 0,0 0,-30 Z" fill="#38bdf8"/>
      <circle cx="0" cy="0" r="5" fill="#ffffff"/>
    </g>

    <g transform="translate(160, 210) scale(0.4)" filter="url(#glowM)">
      <path d="M 0,-30 Q 0,0 30,0 Q 0,0 0,30 Q 0,0 -30,0 Q 0,0 0,-30 Z" fill="#34d399"/>
    </g>
  </g>
</svg>`;

async function main() {
  console.log('Generating SVG icons...');
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), standardSvg, 'utf-8');
  fs.writeFileSync(path.join(iconsDir, 'icon.svg'), standardSvg, 'utf-8');
  fs.writeFileSync(path.join(iconsDir, 'icon-maskable.svg'), maskableSvg, 'utf-8');

  const standardSizes = [16, 32, 48, 72, 96, 128, 144, 152, 180, 192, 384, 512];
  const standardBuffer = Buffer.from(standardSvg);
  const maskableBuffer = Buffer.from(maskableSvg);

  console.log('Rendering standard PNG icons...');
  for (const size of standardSizes) {
    const png = await sharp(standardBuffer).resize(size, size).png().toBuffer();
    fs.writeFileSync(path.join(iconsDir, `icon-${size}.png`), png);
    
    // Key standard PWA aliases
    if (size === 192) {
      fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), png);
    }
    if (size === 512) {
      fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), png);
      fs.writeFileSync(path.join(publicDir, 'icon-512.png'), png);
    }
    if (size === 180) {
      fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), png);
      fs.writeFileSync(path.join(publicDir, 'apple-touch-icon-180x180.png'), png);
      fs.writeFileSync(path.join(iconsDir, 'apple-touch-icon.png'), png);
    }
    if (size === 32) {
      fs.writeFileSync(path.join(publicDir, 'favicon.ico'), png);
      fs.writeFileSync(path.join(publicDir, 'favicon-32x32.png'), png);
    }
    if (size === 16) {
      fs.writeFileSync(path.join(publicDir, 'favicon-16x16.png'), png);
    }
  }

  console.log('Rendering maskable PNG icons...');
  const maskableSizes = [192, 512];
  for (const size of maskableSizes) {
    const png = await sharp(maskableBuffer).resize(size, size).png().toBuffer();
    fs.writeFileSync(path.join(iconsDir, `icon-${size}-maskable.png`), png);
    if (size === 192) {
      fs.writeFileSync(path.join(publicDir, 'pwa-maskable-192x192.png'), png);
    }
    if (size === 512) {
      fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), png);
    }
  }

  console.log('All icons generated successfully!');
}

main().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
