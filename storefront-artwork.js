// Decorative vector compositions used until a merchant uploads a cover.
function sceneArtwork(scene) {
  const shapes = {
    journal: `
      <path fill="url(#soft)" d="M0 0H900V600H0z"/>
      <path fill="var(--color-surface)" d="M115 125l425-46 58 364-433 58z"/>
      <path fill="var(--color-accent)" d="M158 165l352-42 43 265-356 51z"/>
      <path fill="url(#metal)" d="M312 135c107 18 172 110 154 209-16 89-102 142-192 115-95-28-132-126-93-205 26-54 77-101 131-119z"/>
      <path fill="none" stroke="var(--color-surface)" stroke-opacity=".65" stroke-width="3" d="M306 160c-87 47-128 134-91 208 25 51 88 83 150 62"/>
      <path stroke="var(--color-text)" stroke-opacity=".3" stroke-width="2" d="M215 462l135-16m-133 28 85-10"/>`,
    gallery: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <path fill="var(--color-primary)" opacity=".5" d="M0 452l900-83v231H0z"/>
      <ellipse cx="610" cy="485" rx="235" ry="36" fill="#000" opacity=".18" filter="url(#blur)"/>
      <g transform="translate(600 280) rotate(-24)">
        <ellipse rx="165" ry="200" fill="none" stroke="url(#metal)" stroke-width="65"/>
        <ellipse rx="165" ry="200" fill="none" stroke="var(--color-surface)" stroke-opacity=".45" stroke-width="3"/>
      </g>
      <path d="M415 425q160-80 317-35l74 90q-190 63-380 17z" fill="url(#metal)"/>`,
    catalog: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <g stroke="var(--color-border)" stroke-width="3">
        <rect x="50" y="60" width="230" height="220" rx="12" fill="var(--color-surface)"/>
        <rect x="302" y="60" width="260" height="220" rx="12" fill="var(--color-accent)"/>
        <rect x="584" y="60" width="260" height="220" rx="12" fill="url(#metal)"/>
        <rect x="50" y="305" width="340" height="230" rx="12" fill="url(#metal)"/>
        <rect x="413" y="305" width="431" height="230" rx="12" fill="var(--color-surface)"/>
      </g>
      <g fill="var(--color-primary)" opacity=".3"><circle cx="165" cy="157" r="51"/><path d="M366 110h130v115H366z"/><path d="M467 357h315v10H467zm0 34h230v10H467zm0 34h270v10H467z"/></g>`,
    lookbook: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <path fill="var(--color-surface)" opacity=".5" d="M0 0h310L80 600H0z"/>
      <path fill="url(#metal)" d="M491 45l70 0 54 34 111 110-62 65-63-56 49 338q-105 43-223 0l44-338-65 56-60-65L456 79z"/>
      <path fill="none" stroke="var(--color-surface)" stroke-opacity=".5" stroke-width="4" d="M490 54q33 57 72 0m-39 35-12 438m50-435 45 430"/>
      <path fill="var(--color-primary)" opacity=".25" d="M374 540q160 22 315 0l75 60H316z"/>`,
    beauty: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <circle cx="450" cy="300" r="238" fill="var(--color-surface)" opacity=".65"/>
      <circle cx="450" cy="300" r="216" fill="none" stroke="var(--color-accent)" stroke-width="2"/>
      <ellipse cx="451" cy="507" rx="130" ry="18" fill="#000" opacity=".18" filter="url(#blur)"/>
      <rect x="400" y="101" width="100" height="77" rx="12" fill="url(#metal)"/>
      <path fill="url(#glass)" stroke="var(--color-surface)" stroke-width="4" d="M385 171q-35 20-39 63l-10 213q0 49 48 55h134q48-6 48-55l-10-213q-4-43-39-63z"/>
      <rect x="369" y="279" width="164" height="113" rx="3" fill="var(--color-surface)" opacity=".82"/>
      <path d="M409 321h82m-65 18h48" stroke="var(--color-primary)" stroke-width="3" opacity=".6"/>`,
    slate: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <g stroke="var(--color-border)" stroke-width="1" opacity=".8">
        <path d="M0 100h900M0 200h900M0 300h900M0 400h900M0 500h900M100 0v600M200 0v600M300 0v600M400 0v600M500 0v600M600 0v600M700 0v600M800 0v600"/>
      </g>
      <rect x="105" y="110" width="690" height="380" rx="20" fill="var(--color-surface)" stroke="var(--color-border)" stroke-width="3"/>
      <path d="M145 320h70l22-35 25 85 37-157 36 201 41-169 32 95 26-42 35 23h115l25-66 30 110 35-68 29 23h66" fill="none" stroke="var(--color-primary)" stroke-width="6" stroke-linejoin="round"/>
      <g fill="var(--color-accent)"><circle cx="140" cy="145" r="6"/><circle cx="161" cy="145" r="6"/><circle cx="182" cy="145" r="6"/></g>`,
    craft: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <path fill="var(--color-accent)" opacity=".5" d="M0 425q250-55 450 10t450-10v175H0z"/>
      <ellipse cx="460" cy="515" rx="190" ry="22" fill="#000" opacity=".18" filter="url(#blur)"/>
      <path fill="url(#metal)" d="M362 105q82 25 167 0l-15 105q7 44 70 102 47 46 37 116-10 63-76 79H346q-70-16-77-79-9-70 43-116 58-58 64-102z"/>
      <ellipse cx="445" cy="106" rx="84" ry="16" fill="var(--color-primary)"/>
      <g fill="none" stroke="var(--color-surface)" stroke-opacity=".32" stroke-width="3">
        <path d="M294 363q150 29 307 0m-318 25q162 30 327 0m-330 28q165 32 335 0m-326 30q151 30 314 0m-298 29q133 27 280 0"/>
      </g>`,
    heritage: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <path fill="none" stroke="var(--color-accent)" stroke-width="3" d="M150 600V290a300 300 0 0 1 600 0v310M180 600V290a270 270 0 0 1 540 0v310"/>
      <g transform="translate(450 302)">
        <circle r="186" fill="url(#metal)"/><circle r="163" fill="var(--color-surface)" stroke="var(--color-accent)" stroke-width="4"/>
        <path d="M0-145v24m0 242v24m-145-145h24m242 0h24M-102-102l17 17m170 170 17 17m0-204-17 17m-170 170-17 17" stroke="var(--color-primary)" stroke-width="6"/>
        <path d="M-62-60L0 0l76-48" fill="none" stroke="var(--color-primary)" stroke-width="9" stroke-linecap="round"/><circle r="10" fill="var(--color-primary)"/>
      </g>`,
    business: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <path fill="var(--color-accent)" opacity=".45" d="M0 440l900-95v255H0z"/>
      <g stroke="var(--color-border)" stroke-width="2">
        <path fill="url(#metal)" d="M140 290l230-78 166 84-232 91z"/><path fill="var(--color-primary)" d="M140 290v128l164 96V387z"/><path fill="var(--color-accent)" d="M304 387l232-91v131l-232 87z"/>
        <path fill="var(--color-surface)" d="M437 169l177-57 147 72-179 68z"/><path fill="var(--color-primary)" d="M437 169v100l145 83V252z"/><path fill="url(#metal)" d="M582 252l179-68v102l-179 66z"/>
      </g>`,
    industrial: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <g stroke="var(--color-border)" stroke-width="2" opacity=".6"><path d="M0 100h900M0 200h900M0 300h900M0 400h900M0 500h900M100 0v600M200 0v600M300 0v600M400 0v600M500 0v600M600 0v600M700 0v600M800 0v600"/></g>
      <path fill="url(#metal)" stroke="var(--color-primary)" stroke-width="4" d="M395 100h110l17 58 52 23 53-30 78 78-30 53 23 52 58 17v110l-58 17-23 52 30 53-78 78-53-30-52 23-17 58H395l-17-58-52-23-53 30-78-78 30-53-23-52-58-17V349l58-17 23-52-30-53 78-78 53 30 52-23z" transform="translate(90 -20) scale(.8)"/>
      <circle cx="450" cy="300" r="92" fill="var(--color-surface)" stroke="var(--color-primary)" stroke-width="5"/>
      <circle cx="450" cy="300" r="42" fill="none" stroke="var(--color-border)" stroke-width="12"/>`,
    workspace: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/>
      <rect x="91" y="95" width="650" height="390" rx="20" fill="var(--color-surface)" stroke="var(--color-border)" stroke-width="4"/>
      <path d="M91 150h650" stroke="var(--color-border)" stroke-width="3"/>
      <g fill="var(--color-accent)"><circle cx="125" cy="123" r="8"/><circle cx="151" cy="123" r="8"/><circle cx="177" cy="123" r="8"/></g>
      <rect x="122" y="180" width="148" height="270" rx="8" fill="var(--color-background)"/>
      <path d="M144 210h88m-88 28h65m-65 28h78" stroke="var(--color-accent)" stroke-width="8" stroke-linecap="round"/>
      <rect x="298" y="180" width="405" height="175" rx="10" fill="url(#metal)"/>
      <path d="M320 317l66-60 57 33 82-78 65 55 86-61" fill="none" stroke="var(--color-surface)" stroke-width="5"/>
      <g fill="var(--color-accent)" opacity=".7"><rect x="299" y="380" width="120" height="68" rx="8"/><rect x="440" y="380" width="120" height="68" rx="8"/><rect x="581" y="380" width="120" height="68" rx="8"/></g>`,
    playroom: `
      <path fill="url(#soft)" d="M0 0h900v600H0z"/><circle cx="725" cy="120" r="64" fill="var(--color-accent)" opacity=".7"/>
      <path d="M0 435q180-75 380 0t520-12v177H0z" fill="var(--color-surface)" opacity=".8"/>
      <g stroke="var(--color-primary)" stroke-width="5" stroke-linejoin="round"><path d="M180 340l115-130 115 130v135H180z" fill="var(--color-accent)"/><path d="M410 390h205v120H410z" fill="url(#metal)"/><path d="M410 390l55-67h95l55 67" fill="var(--color-surface)"/><circle cx="515" cy="430" r="21" fill="var(--color-primary)"/><circle cx="570" cy="430" r="21" fill="var(--color-primary)"/><path d="M705 280l21 48 52 7-38 36 9 52-44-25-46 25 9-52-38-36 52-7z" fill="var(--color-surface)"/></g>
      <g fill="var(--color-primary)" opacity=".65"><circle cx="117" cy="175" r="9"/><circle cx="660" cy="215" r="7"/><circle cx="330" cy="135" r="6"/><path d="M95 285l9 20 21 3-15 14 4 21-19-10-19 10 4-21-15-14 21-3z"/></g>`
  };
  const art = shapes[scene] || shapes.journal;
  return `<div class="hero-art scene-art" aria-hidden="true"><svg viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice" focusable="false">
    <defs>
      <linearGradient id="soft" x2="1" y2="1"><stop stop-color="var(--color-background)"/><stop offset="1" stop-color="var(--color-accent)"/></linearGradient>
      <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="var(--color-accent)"/><stop offset=".48" stop-color="var(--color-primary)"/><stop offset=".72" stop-color="var(--color-accent)"/><stop offset="1" stop-color="var(--color-primary)"/></linearGradient>
      <linearGradient id="glass" x2="1" y2="1"><stop stop-color="var(--color-surface)"/><stop offset=".5" stop-color="var(--color-accent)"/><stop offset="1" stop-color="var(--color-primary)"/></linearGradient>
      <filter id="blur"><feGaussianBlur stdDeviation="12"/></filter>
    </defs>${art}</svg></div>`;
}

module.exports = { sceneArtwork };
