import { seasons, skies, effectiveWeather, pausedMotion } from './climate.js';

export function setupClimateControls(getConfig, applyConfig, seasonSection) {
  const root = document.querySelector('#climate-controls');
  root.innerHTML = `
    <fieldset class="climate-bar" disabled>
      <legend class="climate-sr">Garden conditions</legend>
      <div class="season-picker" role="group" aria-label="Season"><span class="climate-label" aria-hidden="true">Season</span><div class="season-buttons"></div></div>
      <label class="weather-picker"><span class="climate-label">Weather</span><select id="weather-choice"></select></label>
      <button type="button" class="motion-toggle" id="weather-motion" hidden></button>
    </fieldset>`;
  const bar = root.querySelector('fieldset'),
    seasonButtons = root.querySelector('.season-buttons');
  const weatherSelect = root.querySelector('select'),
    motionButton = root.querySelector('.motion-toggle');
  const sister = document.querySelector('a.sister-site');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let displayed;

  function setClimate({ season, weather, motion } = {}) {
    const config = getConfig();
    if (season !== undefined) config[seasonSection].season = season;
    if (weather !== undefined) config.atmosphere.weather = weather;
    if (motion !== undefined) config.atmosphere.motion = motion;
    return applyConfig(config);
  }

  for (const [value, label] of Object.entries(seasons)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.season = value;
    button.textContent = label;
    button.addEventListener('click', () => {
      if (value !== displayed.season) setClimate({ season: value });
    });
    seasonButtons.append(button);
  }
  for (const [value, label] of Object.entries(skies)) weatherSelect.add(new Option(label, value));
  weatherSelect.addEventListener('change', () => setClimate({ weather: weatherSelect.value }));
  motionButton.onclick = () =>
    setClimate({ motion: pausedMotion(displayed.motion, reducedMotion.matches) ? 'playing' : 'paused' });

  function syncMotion() {
    const active = effectiveWeather(displayed.season, displayed.weather);
    motionButton.hidden = active !== 'rain' && active !== 'snow';
    if (motionButton.hidden) return;
    const paused = pausedMotion(displayed.motion, reducedMotion.matches);
    motionButton.dataset.paused = String(paused);
    motionButton.textContent = (paused ? 'Play ' : 'Pause ') + (active === 'rain' ? 'rain' : 'snow');
  }
  reducedMotion.addEventListener('change', syncMotion);

  function refresh(config) {
    const season = config[seasonSection].season,
      { weather, motion } = config.atmosphere;
    const changed = displayed && (displayed.season !== season || displayed.weather !== weather);
    displayed = { season, weather, motion };
    for (const button of seasonButtons.children)
      button.setAttribute('aria-pressed', String(button.dataset.season === season));
    weatherSelect.options[0].textContent = season === 'winter' ? 'Seasonal · Snow' : 'Seasonal · Clear sky';
    weatherSelect.value = weather;
    syncMotion();
    function setParams(url) {
      url.searchParams.set('season', season);
      url.searchParams.set('weather', weather);
      return url;
    }
    if (changed) {
      try {
        history.replaceState(history.state, '', setParams(new URL(location.href)));
      } catch {
        /* Embedded pages and rapid scripted changes can restrict history updates. */
      }
    }
    if (sister) sister.href = setParams(new URL(sister.href)).href;
  }
  refresh(getConfig());
  return {
    refresh,
    setClimate,
    setAvailable(live) {
      bar.disabled = !live;
    },
  };
}
