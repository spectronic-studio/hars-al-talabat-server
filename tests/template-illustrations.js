// Original illustrations used only in template screenshot previews.
const palettes = [
  ['#d9c7af','#efe3d1','#a97450','#d6a47b'],
  ['#c6d2c8','#e1e8de','#557c69','#90aa91'],
  ['#d9bdb0','#f0d9c9','#ae6f58','#d89d7c'],
  ['#c7c4b7','#e8e2d4','#777969','#a8a891'],
  ['#d3c4a9','#eee1ca','#b28c5c','#d2ae79'],
  ['#c4c7cc','#e2e3e3','#697787','#99a4ad']
];
const shapes = [
  'M184 110 C185 132 179 151 160 169 C131 194 119 223 126 260 C132 299 158 322 205 324 C252 322 278 299 284 260 C291 223 279 194 250 169 C231 151 225 132 226 110 Z',
  'M164 144 Q170 159 153 181 Q125 214 130 270 Q134 320 205 326 Q276 320 280 270 Q285 214 257 181 Q240 159 246 144 Z',
  'M135 186 Q140 211 146 239 Q157 293 205 302 Q253 293 264 239 Q270 211 275 186 Z',
  'M148 144 L151 267 Q153 311 205 317 Q257 311 259 267 L262 144 Z',
  'M190 105 L186 149 Q151 182 139 227 Q130 271 150 304 Q168 325 205 327 Q242 325 260 304 Q280 271 271 227 Q259 182 224 149 L220 105 Z',
  'M143 174 Q146 202 150 243 Q154 306 205 316 Q256 306 260 243 Q264 202 267 174 Z'
];
function vessel(i, prefix) {
  const p = palettes[i], d = shapes[i];
  const rimY = [110,144,186,144,105,174][i], rimW = [21,41,70,57,15,62][i];
  const lines = Array.from({length: 13}, (_, n) => {
    const x = 135 + n * 12;
    return `<path d="M${x} 105 Q${x - 10} 225 ${x + 7} 335" fill="none" stroke="${p[2]}" stroke-opacity=".22" stroke-width="2"/>`;
  }).join('');
  return `<defs>
    <linearGradient id="${prefix}clay"><stop stop-color="${p[2]}"/><stop offset=".28" stop-color="${p[3]}"/><stop offset=".65" stop-color="${p[3]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
    <clipPath id="${prefix}clip"><path d="${d}"/></clipPath>
    <filter id="${prefix}blur"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <ellipse cx="211" cy="329" rx="91" ry="13" fill="#45372d" opacity=".24" filter="url(#${prefix}blur)"/>
  ${i === 3 || i === 5 ? `<path d="M255 189 C315 170 319 252 260 262" fill="none" stroke="${p[2]}" stroke-width="13"/><path d="M255 189 C315 170 319 252 260 262" fill="none" stroke="${p[3]}" stroke-width="8"/>` : ''}
  <path d="${d}" fill="url(#${prefix}clay)"/>
  <g clip-path="url(#${prefix}clip)">${lines}</g>
  <ellipse cx="205" cy="${rimY}" rx="${rimW}" ry="6" fill="${p[2]}" stroke="${p[3]}" stroke-width="3"/>
  <ellipse cx="205" cy="${rimY + 1}" rx="${rimW * .76}" ry="3" fill="#554234" opacity=".55"/>`;
}
function illustration(i, cover = false) {
  const p = palettes[i];
  const scene = cover
    ? `<defs><radialGradient id="spot" cx=".77" cy=".27" r=".78"><stop stop-color="#d7ad88"/><stop offset=".48" stop-color="#93725d"/><stop offset="1" stop-color="#453a32"/></radialGradient>
       <linearGradient id="table" x1="0" x2="1" y1="0" y2=".4"><stop stop-color="#4c3d32"/><stop offset="1" stop-color="#b99a7a"/></linearGradient></defs>
       <rect width="900" height="500" fill="url(#spot)"/><path d="M0 384 L900 340 V500 H0Z" fill="url(#table)"/>
       <path d="M0 384 L900 340" stroke="#e5d5bb" stroke-opacity=".45" stroke-width="2"/>
       <g transform="translate(375 -8) scale(1.18)">${vessel(0,'a')}</g>
       <g transform="translate(595 80) scale(.83)">${vessel(1,'b')}</g>
       <g transform="translate(720 145) scale(.62)">${vessel(2,'c')}</g>`
    : `<rect width="410" height="410" fill="url(#wall)"/><path d="M0 310 L410 286 V410 H0Z" fill="${p[0]}"/>
       <path d="M0 310 L410 286" stroke="${p[1]}" stroke-width="2"/>
       <path d="M0 0 H85 L0 270Z" fill="#fff" opacity=".12"/>${vessel(i,'v')}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cover ? '900 500' : '410 410'}">
    <defs><linearGradient id="wall" x2=".8" y2="1"><stop stop-color="${p[1]}"/><stop offset="1" stop-color="${p[0]}"/></linearGradient></defs>${scene}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
// Original category illustrations for the optional screenshot previews.
function categoryIllustration(kind, i, cover = false) {
  const sets = {
    fashion: [['#d7c7b9','#a76542','#76432d'],['#c5b2a2','#342d29','#191715'],['#e1cbbd','#b77965','#845344']],
    beauty: [['#e6cbd4','#b9748e','#79495e'],['#e9d3d5','#c58772','#96594b'],['#e2d2df','#9c7798','#71566e']],
    tech: [['#253749','#799db9','#354b60'],['#202f40','#80c8c2','#2d666a'],['#344354','#b0bac8','#657486']],
    artisan: [['#dfc69b','#a56035','#70402b'],['#e8d2a8','#7e6037','#4e3921'],['#d8bf99','#a37a49','#64472b']]
  };
  const p = sets[kind][i % 3], id = 'p' + i;
  const art = kind === 'fashion' ? `
    <path d="M207 245 Q204 112 294 108 Q384 112 380 245" fill="none" stroke="${p[2]}" stroke-width="24"/>
    <path d="M207 245 Q204 112 294 108 Q384 112 380 245" fill="none" stroke="${p[1]}" stroke-width="14"/>
    <path d="M149 235 Q292 208 437 235 L460 432 Q460 466 425 473 L164 473 Q131 466 132 432Z" fill="url(#${id})" stroke="${p[2]}" stroke-width="4"/>
    <path d="M151 249 Q294 227 436 249 L423 324 Q292 352 164 324Z" fill="${p[1]}" stroke="${p[2]}" stroke-width="3"/>
    <path d="M164 336 Q292 357 426 335 M150 434 Q291 455 444 434" fill="none" stroke="#fff" opacity=".3" stroke-dasharray="3 5" stroke-width="2"/>
    <rect x="269" y="313" width="49" height="25" rx="5" fill="#c8a66a" stroke="#725833" stroke-width="2"/>
    <rect x="282" y="320" width="22" height="10" rx="3" fill="#765b37"/>`
    : kind === 'beauty' ? `
    <rect x="248" y="102" width="104" height="65" rx="9" fill="url(#${id})" stroke="${p[2]}" stroke-width="3"/>
    <path d="M219 171 Q219 154 240 150 H361 Q381 154 381 171 L405 415 Q408 446 380 454 H219 Q192 446 195 415Z" fill="url(#${id})" opacity=".9" stroke="${p[2]}" stroke-width="4"/>
    <path d="M212 187 L204 408 Q204 434 225 438" fill="none" stroke="#fff" stroke-width="8" opacity=".35"/>
    <rect x="228" y="246" width="145" height="103" rx="2" fill="#fff9f5" opacity=".88"/>
    <path d="M257 276 H344 M273 291 H328 M264 316 H338" stroke="${p[2]}" stroke-width="3" opacity=".55"/>`
    : kind === 'tech' ? `
    <path d="M148 314 V239 Q148 102 300 99 Q452 102 452 239 V314" fill="none" stroke="${p[2]}" stroke-width="43"/>
    <path d="M148 314 V239 Q148 102 300 99 Q452 102 452 239 V314" fill="none" stroke="url(#${id})" stroke-width="25"/>
    <path d="M174 208 Q192 133 300 126 Q408 133 426 208" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="5"/>
    <g transform="rotate(-12 174 340)"><rect x="120" y="264" width="105" height="160" rx="38" fill="url(#${id})" stroke="${p[2]}" stroke-width="7"/><rect x="139" y="282" width="69" height="122" rx="28" fill="${p[2]}"/></g>
    <g transform="rotate(12 426 340)"><rect x="375" y="264" width="105" height="160" rx="38" fill="url(#${id})" stroke="${p[2]}" stroke-width="7"/><rect x="392" y="282" width="69" height="122" rx="28" fill="${p[2]}"/></g>`
    : kind === 'kids' ? `
    <path d="M115 390h370v42H115z" fill="${p[2]}" opacity=".75"/>
    <path d="M140 390V235l95-88 98 88v155z" fill="url(#metal)" stroke="${p[2]}" stroke-width="5"/>
    <rect x="196" y="285" width="78" height="105" rx="12" fill="${p[0]}" stroke="${p[2]}" stroke-width="4"/>
    <path d="M325 350l56-126 56 126z" fill="${p[1]}" stroke="${p[2]}" stroke-width="5"/><circle cx="381" cy="204" r="32" fill="${p[0]}" stroke="${p[2]}" stroke-width="5"/>
    <path d="M383 207l11-20" stroke="${p[2]}" stroke-width="5" stroke-linecap="round"/><circle cx="156" cy="140" r="12" fill="${p[1]}"/><path d="M460 114l12 25 27 4-20 19 5 27-24-13-24 13 5-27-20-19 27-4z" fill="${p[0]}" stroke="${p[2]}" stroke-width="3"/>`
    : `
    <path d="M204 165 H396 L409 401 Q409 438 376 447 H224 Q191 438 191 401Z" fill="url(#${id})" stroke="${p[2]}" stroke-width="4"/>
    <g fill="${p[2]}" opacity=".55">${Array.from({length: 45}, (_, n) => `<ellipse cx="${210 + (n % 9) * 22}" cy="${190 + Math.floor(n / 9) * 48}" rx="7" ry="11" transform="rotate(${n * 19} ${210 + (n % 9) * 22} ${190 + Math.floor(n / 9) * 48})"/>`).join('')}</g>
    <rect x="190" y="130" width="220" height="42" rx="10" fill="url(#${id})" stroke="${p[2]}" stroke-width="3"/>
    <rect x="208" y="246" width="184" height="104" rx="3" fill="#f5e6c9"/><path d="M237 274 H363 M250 291 H350 M260 321 H340" stroke="${p[2]}" stroke-width="3" opacity=".65"/>`;
  const scene = cover
    ? `<rect width="900" height="500" fill="url(#wall)"/><path d="M0 385 L900 350 V500 H0Z" fill="${p[2]}" opacity=".3"/>
       <g transform="translate(380 -25) scale(.95)"><ellipse cx="300" cy="467" rx="170" ry="16" fill="#000" opacity=".19" filter="url(#blur)"/>${art}</g>`
    : `<rect width="600" height="600" fill="url(#wall)"/><path d="M0 460 L600 420 V600 H0Z" fill="${p[2]}" opacity=".2"/>
       <ellipse cx="305" cy="470" rx="175" ry="19" fill="#000" opacity=".22" filter="url(#blur)"/>${art}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cover ? '900 500' : '600 600'}">
    <defs><linearGradient id="wall" x2="1" y2=".8"><stop stop-color="${p[0]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
    <linearGradient id="${id}" x2=".9" y2=".65"><stop stop-color="${p[2]}"/><stop offset=".25" stop-color="${p[1]}"/><stop offset=".56" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="10"/></filter></defs>${scene}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function audienceIllustration(kind, i, cover = false) {
  const colors = {
    heritage: [['#49352f','#d2ae6b','#79563c'],['#523443','#d4b78a','#8b6657']],
    modern: [['#cbded5','#438878','#285d50'],['#d7ddd5','#748c81','#40594d']],
    electro: [['#30343a','#e8a928','#626871'],['#373d44','#d5ad4f','#525c66']],
    digital: [['#d5d2ff','#6258ce','#302c73'],['#c6d8ff','#526ccb','#293e8d']],
    kids: [['#ffe0c4','#ff9c79','#6d568f'],['#d9f0de','#7fc6a0','#507eb3']]
  };
  const p = colors[kind][i % 2];
  const art = kind === 'heritage' ? `
    <rect x="247" y="62" width="106" height="426" rx="38" fill="url(#metal)" stroke="${p[2]}" stroke-width="5"/>
    <path d="M262 80V470 M338 80V470" stroke="#fff4c9" opacity=".45" stroke-width="3"/>
    <circle cx="300" cy="275" r="117" fill="url(#metal)" stroke="${p[1]}" stroke-width="8"/>
    <circle cx="300" cy="275" r="98" fill="#302820" stroke="#e6c68e" stroke-width="3"/>
    ${Array.from({length:12},(_,n)=>`<path d="M300 187v12" stroke="#e6c68e" stroke-width="4" transform="rotate(${n*30} 300 275)"/>`).join('')}
    <path d="M300 275l-34-49 M300 275l51-31" stroke="#e6c68e" stroke-width="6" stroke-linecap="round"/><circle cx="300" cy="275" r="7" fill="#e6c68e"/>`
    : kind === 'modern' ? `
    <ellipse cx="300" cy="443" rx="110" ry="18" fill="url(#metal)"/>
    <path d="M300 440L316 270 230 176" fill="none" stroke="${p[2]}" stroke-width="17" stroke-linecap="round"/>
    <circle cx="316" cy="270" r="15" fill="url(#metal)"/>
    <path d="M150 198Q175 118 245 129L301 190Z" fill="url(#metal)" stroke="${p[2]}" stroke-width="3"/>
    <path d="M150 198L301 190" stroke="#f8e9bc" stroke-width="8"/>`
    : kind === 'electro' ? `
    <path d="M389 214Q473 202 466 291Q463 337 398 354" fill="none" stroke="${p[2]}" stroke-width="24"/>
    <path d="M199 207L149 185 183 252" fill="url(#metal)" stroke="${p[2]}" stroke-width="4"/>
    <path d="M199 194Q302 159 390 194L413 384Q414 421 380 431H220Q185 421 186 384Z" fill="url(#metal)" stroke="${p[2]}" stroke-width="5"/>
    <path d="M200 193Q292 147 388 193" fill="${p[2]}"/>
    <rect x="173" y="427" width="252" height="23" rx="10" fill="#22262b"/>
    <path d="M207 230v130" stroke="#fff" opacity=".23" stroke-width="7"/><circle cx="385" cy="398" r="6" fill="#ffb629"/>`
    : `
    <rect x="111" y="131" width="378" height="242" rx="17" fill="#252340" stroke="${p[2]}" stroke-width="6"/>
    <rect x="128" y="147" width="344" height="209" rx="7" fill="url(#metal)"/>
    <path d="M172 307l68-88 57 47 67-93 68 89" fill="none" stroke="#fff" opacity=".46" stroke-width="6"/>
    <path d="M111 372H489L540 425Q542 442 515 445H84Q58 442 60 425Z" fill="${p[1]}" stroke="${p[2]}" stroke-width="4"/>
    <path d="M248 383h104l22 23H226z" fill="${p[2]}" opacity=".65"/>`;
  const scene = cover
    ? `<rect width="900" height="500" fill="url(#wall)"/><g transform="translate(330 -20) scale(.96)">${art}</g>`
    : `<rect width="600" height="600" fill="url(#wall)"/><ellipse cx="300" cy="465" rx="185" ry="20" fill="#000" opacity=".18" filter="url(#blur)"/>${art}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cover ? '900 500' : '600 600'}">
    <defs><linearGradient id="wall" x2="1" y2="1"><stop stop-color="${p[0]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
    <linearGradient id="metal" x2=".9" y2=".65"><stop stop-color="${p[2]}"/><stop offset=".3" stop-color="${p[1]}"/><stop offset=".58" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="9"/></filter></defs>${scene}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
module.exports = { illustration, categoryIllustration, audienceIllustration };
