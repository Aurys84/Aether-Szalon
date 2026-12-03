import { safeTrim, sanitizeCityName } from './location-filter.js';
import { buildMarketplaceLinks, formatTradeSurveyText } from './channels.js';

export function createPanelsMarketController({
  dom,
  storageKey,
  getEffectiveLocationContext,
  getSubtopicValue,
  onAfterMarketApply,
  onShopOnMap
}) {
  function getTradeSurveyData() {
    const loc = getEffectiveLocationContext?.() || {};
    return {
      item: safeTrim(dom.marketItemInput?.value),
      city: safeTrim(loc.queryCity || loc.city),
      minPrice: safeTrim(dom.marketMinPriceInput?.value),
      maxPrice: safeTrim(dom.marketMaxPriceInput?.value)
    };
  }

  function refreshMarketLinks(overrideQuery = '') {
    const survey = getTradeSurveyData();
    const effectiveSurvey = {
      ...survey,
      item: safeTrim(overrideQuery || survey.item),
      city: safeTrim(survey.city),
      minPrice: safeTrim(survey.minPrice),
      maxPrice: safeTrim(survey.maxPrice)
    };
    return buildMarketplaceLinks(effectiveSurvey, {
      vateraLink: dom.vateraLink,
      jofogasLink: dom.jofogasLink,
      temuLink: dom.temuLink,
      ebayLink: dom.ebayLink
    });
  }

  function saveMarketInputs() {
    if (!storageKey) return;
    localStorage.setItem(storageKey, JSON.stringify({
      item: safeTrim(dom.marketItemInput?.value),
      city: '',
      minPrice: safeTrim(dom.marketMinPriceInput?.value),
      maxPrice: safeTrim(dom.marketMaxPriceInput?.value)
    }));
    refreshMarketLinks();
  }

  function updateCityPlaceholder() {
    const loc = getEffectiveLocationContext?.() || {};
    const hint = (loc.source === 'gps' || loc.source === 'map_gps' || loc.source === 'pin')
      ? (sanitizeCityName(loc.queryCity) || safeTrim(loc.coordsText) || 'GPS tartózkodási hely')
      : 'GPS tartózkodási hely';

    if (dom.marketCityInput) {
      dom.marketCityInput.value = '';
      dom.marketCityInput.placeholder = `Település (alap: ${hint})`;
    }
    if (dom.companyCityInput) {
      dom.companyCityInput.placeholder = `Település (alap: ${hint})`;
    }
    if (dom.companySectorInput) {
      dom.companySectorInput.placeholder = 'Szakma vagy cégkulcsszó...';
    }
  }

  function loadMarketInputs() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
      if (dom.marketItemInput && data.item) dom.marketItemInput.value = safeTrim(data.item);
      if (dom.marketMinPriceInput && data.minPrice) dom.marketMinPriceInput.value = safeTrim(data.minPrice);
      if (dom.marketMaxPriceInput && data.maxPrice) dom.marketMaxPriceInput.value = safeTrim(data.maxPrice);
    } catch (_) {}
    updateCityPlaceholder();
    refreshMarketLinks();
  }

  function allPanels() {
    return [
      dom.companyPanel,
      dom.marketPanel,
      dom.kbPanel,
      dom.geoPanel,
      dom.settingsPanel
    ].filter(Boolean);
  }

  function closeTopDrawers() {
    for (const panel of allPanels()) {
      panel.classList.add('hidden');
    }
  }

  async function togglePanel(targetPanel, openState = null, onGeoOpen = null) {
    const willOpen = openState !== null ? Boolean(openState) : Boolean(targetPanel?.classList.contains('hidden'));

    for (const panel of allPanels()) {
      panel.classList.toggle('hidden', !(panel === targetPanel && willOpen));
    }

    if (willOpen && targetPanel) {
      targetPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    if (willOpen && targetPanel === dom.geoPanel && typeof onGeoOpen === 'function') {
      await onGeoOpen();
      return willOpen;
    }

    if (willOpen && (targetPanel === dom.marketPanel || targetPanel === dom.companyPanel)) {
      updateCityPlaceholder();
    }

    return willOpen;
  }

  async function applyMarketFilters() {
    saveMarketInputs();
    const survey = getTradeSurveyData();
    const itemText = safeTrim(survey.item);
    const loc = getEffectiveLocationContext?.() || {};
    const displayLabel = safeTrim(loc.displayLabel) || 'GPS tartózkodási hely';
    const subtopic = getSubtopicValue?.() || 'buy';
    const formatted = safeTrim(formatTradeSurveyText(itemText, subtopic, { ...survey, item: itemText }));

    closeTopDrawers();
    if (typeof onAfterMarketApply === 'function') {
      await onAfterMarketApply({ itemText, displayLabel, formatted });
    }
  }

  async function runMarketShopOnMap() {
    saveMarketInputs();
    const survey = getTradeSurveyData();
    const loc = getEffectiveLocationContext?.() || {};
    const displayLabel = safeTrim(loc.displayLabel) || 'GPS tartózkodási hely';
    const itemPart = safeTrim(survey.item) || 'szaküzlet';

    if (typeof onShopOnMap === 'function') {
      await onShopOnMap({ itemPart, displayLabel });
    }
  }

  return {
    getTradeSurveyData,
    saveMarketInputs,
    loadMarketInputs,
    refreshMarketLinks,
    updateCityPlaceholder,
    togglePanel,
    closeTopDrawers,
    applyMarketFilters,
    runMarketShopOnMap
  };
}
