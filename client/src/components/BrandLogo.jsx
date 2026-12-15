import React from 'react';

/** The Cube Connect crest: the emblem cube over the gold title. */
const BrandLogo = ({ as: Heading = 'h1' }) => (
  <div className="cc-crest">
    <div className="cc-enter">
      <img src="/logo-cube.png" alt="" aria-hidden="true" className="cc-crest__cube" width="384" height="384" />
    </div>
    <div className="cc-enter" style={{ '--i': 1 }}>
      <Heading className="cc-crest__title">Cube Connect</Heading>
    </div>
    <div className="cc-rule cc-enter" style={{ '--i': 2 }} aria-hidden="true">
      <span className="cc-rule__gem" />
    </div>
  </div>
);

export default BrandLogo;
