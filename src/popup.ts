// Popups live outside the scroll container. Carry only grid-specific theme
// overrides across that boundary and leave inherited body defaults in CSS.
export function mountPopup(popup: HTMLElement, source: Element) {
  const theme = getComputedStyle(source);
  const base = getComputedStyle(document.body);
  for (const property of theme) {
    if (!property.startsWith('--lg-')) continue;
    const value = theme.getPropertyValue(property);
    if (value !== base.getPropertyValue(property)) popup.style.setProperty(property, value);
  }
  document.body.append(popup);
}
