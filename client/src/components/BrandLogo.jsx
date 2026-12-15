import React from 'react';

/**
 * The Cube Connect lockup: the emblem cube resting on its own shadow, with the
 * chunky wordmark underneath. Used on the home screen.
 */
const BrandLogo = ({ animated = true }) => (
  <div className={`cc-logo ${animated ? 'cc-logo--animated' : ''}`}>
    <div className="cc-logo__mark" aria-hidden="true">
      <img src="/logo-cube.png" alt="" className="cc-logo__cube" width="384" height="384" />
      <span className="cc-logo__shadow" />
    </div>
    <h1 className="cc-logo__word">
      <span className="cc-logo__cube-word">Cube</span>{' '}
      <span className="cc-logo__connect-word">Connect</span>
    </h1>
  </div>
);

export default BrandLogo;
