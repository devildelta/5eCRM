(function () {
  'use strict';

  const paths = Object.freeze({
    'resource-reset': 'M8 3a5 5 0 1 1-4.546 2.914.5.5 0 0 0-.908-.418A6 6 0 1 0 8 2z M8 4.5V1.5a.5.5 0 0 0-.854-.354L4.146 4.146A.5.5 0 0 0 4.5 5h3a.5.5 0 0 0 .5-.5',
    'resource-use': 'M2 8a.5.5 0 0 1 .5-.5h11a.5.5 0 0 1 0 1h-11A.5.5 0 0 1 2 8',
    'hp-collapse': 'M1.646 11.854a.5.5 0 0 0 .708 0L8 6.207l5.646 5.647a.5.5 0 0 0 .708-.708l-6-6a.5.5 0 0 0-.708 0l-6 6a.5.5 0 0 0 0 .708',
    'hp-expand': 'M1.646 4.146a.5.5 0 0 1 .708 0L8 9.793l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708'
  });

  function create(name) {
    if (!Object.prototype.hasOwnProperty.call(paths, name)) {
      throw new Error('Unsupported CR icon "' + name + '".');
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', paths[name]);
    svg.appendChild(path);
    return svg;
  }

  const api = Object.freeze({
    create: create,
    names: Object.freeze(Object.keys(paths))
  });

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }

  const app = document.getElementById('crApp');
  if (!app) throw new Error('Unable to register CR icons without the CR page.');
  Object.defineProperty(app, 'resourceIcons', { value: api });
})();
