"use client";

import SophisticatedMetalCalculator from "../SophisticatedMetalCalculator";

export default function GoldCalculator({ cityName, stateName, isStatePage, history }) {
  return <SophisticatedMetalCalculator initialMetal="gold" initialCity={cityName} initialState={stateName} isStatePage={isStatePage} history={history} />;
}
