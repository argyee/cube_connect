// The six cube designs: each player colour has its own enamel and emblem, taken
// from the game's crest. No three.js in here, so the header can draw them too.

export const CUBE_LOOKS = [
  { name: 'Blue', color: '#3b82f6', body: '#1c62d8', emblem: 'compass' },
  { name: 'Red', color: '#ef4444', body: '#c81d1f', emblem: 'shield' },
  { name: 'Green', color: '#22c55e', body: '#12913d', emblem: 'dragon' },
  { name: 'Amber', color: '#f59e0b', body: '#ffb300', emblem: 'sun', ink: '#4a2200' },
  { name: 'Purple', color: '#8b5cf6', body: '#6a35d8', emblem: 'moon' },
  { name: 'Pink', color: '#ec4899', body: '#d92a83', emblem: 'rose' }
];

/** Which cube design goes with a player's colour (or, failing that, their place in the list). */
export const lookIndex = (color, fallback = 0) => {
  const i = CUBE_LOOKS.findIndex((p) => p.color === color);
  return i < 0 ? fallback % CUBE_LOOKS.length : i;
};

const DRAGON = 'M455 173L451 180L451 187L463 217L487 257L507 283L513 288L523 291L600 299L618 323L621 333L620 336L580 313L470 295L413 278L337 242L283 203L273 204L268 213L276 230L297 254L328 283L365 310L440 343L453 345L477 341L481 343L479 353L481 357L520 365L527 368L528 373L523 375L483 372L420 359L380 345L373 347L374 353L381 363L424 393L450 404L497 413L493 417L477 419L424 417L447 437L463 446L480 449L520 448L529 450L531 453L517 467L512 487L514 507L523 524L533 531L547 528L549 530L542 540L524 550L521 553L524 557L547 560L593 549L630 548L657 552L690 562L723 577L730 587L729 610L733 612L753 600L774 583L792 563L793 555L783 554L760 561L757 557L757 544L753 541L743 540L723 547L720 543L719 530L715 527L697 524L680 515L647 510L646 507L663 499L690 500L710 509L733 512L747 521L770 521L774 523L780 536L803 529L823 541L832 533L844 513L864 460L847 426L824 400L817 397L810 399L807 403L809 417L801 423L783 417L763 406L750 393L750 387L756 373L746 360L735 353L697 340L667 322L653 318L620 294L603 292L503 217L467 173L457 172ZM291 317L283 321L273 331L257 334L238 347L234 353L237 367L221 387L218 397L220 403L231 413L232 433L240 444L253 450L273 449L283 458L293 460L300 457L313 445L333 443L341 437L346 430L349 410L362 397L364 383L363 377L353 370L350 363L349 333L333 324L323 328L313 327L303 316L293 316ZM277 346L300 344L316 350L317 357L303 370L293 375L287 372L270 357L271 350L275 347ZM327 366L333 365L337 368L341 390L337 405L330 408L326 407L312 393L309 387L326 367ZM253 369L260 372L275 390L274 397L263 410L253 415L247 407L244 383L247 373L251 370ZM623 386L660 392L686 403L710 430L712 437L707 440L700 438L690 429L657 432L646 430L636 420L633 403L621 390L622 387ZM287 406L300 408L317 423L317 429L313 432L300 435L277 436L268 430L270 420L286 407ZM131 410L120 417L107 434L100 435L87 429L70 439L60 453L66 467L65 477L58 487L43 495L41 503L43 519L57 522L65 530L68 540L63 557L70 567L77 571L93 564L110 568L118 573L121 583L127 585L140 580L150 569L188 543L201 520L223 510L226 493L224 487L209 480L202 467L202 460L210 443L200 428L190 426L173 432L160 430L153 427L147 411L133 409ZM403 443L357 456L320 470L262 500L258 503L260 505L287 499L293 500L294 503L230 537L187 567L167 585L140 617L121 653L127 654L160 636L171 637L172 643L161 687L160 727L170 771L183 802L203 830L247 867L273 880L313 892L323 892L333 884L377 894L417 894L443 890L485 877L532 857L545 847L483 855L440 851L424 847L421 843L423 830L427 827L477 835L510 833L540 828L564 820L597 804L624 780L620 778L580 791L550 795L497 789L447 766L420 744L407 748L400 745L389 727L382 700L380 687L367 703L362 687L365 640L376 610L407 566L413 565L417 573L420 572L450 539L490 510L492 503L490 501L483 500L453 510L417 527L387 546L361 567L326 610L316 630L307 661L304 687L307 713L317 744L330 771L357 804L383 824L406 837L410 843L393 840L367 828L337 806L315 783L298 757L286 727L280 697L279 660L277 655L267 665L253 687L227 741L223 740L222 730L231 690L248 650L278 607L306 577L340 548L383 522L427 502L484 483L493 477L495 467L490 463L463 461L423 441L403 443ZM120 452L137 450L157 455L172 467L182 483L184 503L177 523L163 538L147 547L123 548L100 537L90 527L81 510L81 493L87 477L100 463L117 453ZM807 456L817 460L822 467L822 477L816 477L801 463L800 460L805 457ZM631 623L623 630L620 650L613 660L587 668L573 657L563 657L531 683L526 693L539 710L540 720L527 741L507 746L499 750L492 763L493 773L527 779L557 775L561 770L573 737L590 716L617 699L653 690L683 697L708 713L723 740L725 773L719 790L709 807L687 825L653 836L607 831L590 842L549 870L546 873L547 878L553 880L577 866L587 865L613 873L619 897L623 902L660 898L667 890L672 870L680 864L703 855L730 868L762 843L767 833L752 817L756 800L767 783L790 776L799 767L802 733L797 729L770 726L754 700L757 690L773 670L767 660L743 643L733 645L713 658L690 654L678 647L673 623L660 620L633 622ZM132 693L117 694L108 707L108 713L120 723L120 737L118 747L106 760L105 770L112 787L117 788L130 785L137 787L145 797L149 807L150 817L157 822L167 822L170 817L148 780L141 760L136 730L139 693L137 691L133 693Z';

const canvasOf = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};

// Each is drawn white on clear, in a box from -0.5 to 0.5.
const star = (x, points, outer, inner, turn = 0) => {
  x.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.closePath();
  x.fill();
};
const disc = (x, r, cx = 0, cy = 0) => {
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fill();
};
const cut = (x, draw) => {
  x.save();
  x.globalCompositeOperation = 'destination-out';
  draw();
  x.restore();
};
const EMBLEMS = {
  compass(x) {
    disc(x, 0.31);
    cut(x, () => disc(x, 0.262));
    cut(x, () => star(x, 4, 0.47, 0.115));
    star(x, 4, 0.25, 0.06, Math.PI / 4);
    cut(x, () => star(x, 4, 0.46, 0.105));
    star(x, 4, 0.44, 0.075);
    cut(x, () => disc(x, 0.028));
  },
  shield(x) {
    const shape = (s) => {
      x.save();
      x.scale(s, s);
      x.beginPath();
      x.moveTo(0, -0.42);
      x.quadraticCurveTo(0.16, -0.31, 0.36, -0.32);
      x.bezierCurveTo(0.38, 0.05, 0.27, 0.29, 0, 0.44);
      x.bezierCurveTo(-0.27, 0.29, -0.38, 0.05, -0.36, -0.32);
      x.quadraticCurveTo(-0.16, -0.31, 0, -0.42);
      x.fill();
      x.restore();
    };
    shape(1);
    cut(x, () => shape(0.78));
    // the many-sided die on the crest's shield
    x.save();
    x.translate(0, -0.01);
    star(x, 3, 0.235, 0.205, 0);
    cut(x, () => {
      x.lineWidth = 0.026;
      x.lineJoin = 'round';
      x.beginPath();
      const v = (r, d) => [Math.cos((d * Math.PI) / 180) * r, Math.sin((d * Math.PI) / 180) * r];
      const inner = [-90, 30, 150].map((d) => v(0.125, d));
      const outer = [-90, -30, 30, 90, 150, 210].map((d) => v(0.25, d));
      inner.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p));
      x.closePath();
      [[0, 0], [0, 1], [0, 5], [1, 1], [1, 2], [1, 3], [2, 3], [2, 4], [2, 5]].forEach(([a, b]) => {
        x.moveTo(...inner[a]);
        x.lineTo(...outer[b]);
      });
      x.stroke();
    });
    x.restore();
  },
  dragon(x) {
    x.save();
    x.scale(0.00104, 0.00104);
    x.translate(-462, -540);
    x.fill(new Path2D(DRAGON), 'evenodd');
    x.restore();
  },
  sun(x) {
    star(x, 8, 0.45, 0.2);
    star(x, 8, 0.34, 0.2, Math.PI / 8);
    cut(x, () => disc(x, 0.205));
    disc(x, 0.165);
    cut(x, () => disc(x, 0.105));
    star(x, 8, 0.088, 0.045);
  },
  moon(x) {
    disc(x, 0.39, -0.03, 0);
    cut(x, () => disc(x, 0.315, 0.115, -0.055));
    x.save();
    x.translate(0.13, -0.06);
    star(x, 4, 0.215, 0.06);
    x.restore();
    x.save();
    x.translate(0.3, 0.22);
    star(x, 4, 0.095, 0.028);
    x.restore();
  },
  rose(x) {
    const petals = (r, size, turn) => {
      for (let i = 0; i < 5; i++) {
        const a = turn + (i * Math.PI * 2) / 5;
        disc(x, size, Math.cos(a) * r, Math.sin(a) * r);
      }
    };
    const veins = (r0, r1, turn) => {
      x.lineWidth = 0.028;
      for (let i = 0; i < 5; i++) {
        const a = turn + (i * Math.PI * 2) / 5;
        x.beginPath();
        x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        x.stroke();
      }
    };
    const up = -Math.PI / 2;
    star(x, 5, 0.46, 0.2, Math.PI / 5); // sepals between the petals
    cut(x, () => petals(0.24, 0.205, up));
    petals(0.235, 0.178, up);
    cut(x, () => veins(0.1, 0.5, up + Math.PI / 5));
    cut(x, () => petals(0.115, 0.118, up + Math.PI / 5));
    petals(0.108, 0.092, up + Math.PI / 5);
    cut(x, () => disc(x, 0.082));
    disc(x, 0.055);
  }
};

export const drawEmblem = (ctx, id, size) => {
  // on its own layer, because the emblems are partly cut out
  const [layer, x] = canvasOf(Math.ceil(size));
  x.translate(size / 2, size / 2);
  x.scale(size, size);
  x.fillStyle = x.strokeStyle = '#fff';
  EMBLEMS[id](x);
  ctx.drawImage(layer, 0, 0);
};

