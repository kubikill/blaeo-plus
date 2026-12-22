// changes in Firefox 162 caused the BLAEO footer to appear midway through the page
// so we're going to force layout when the page height changes
// stupid hack, but it works
export function initFooterFix() {
  new ResizeObserver(() => {
    const footer = document.querySelector<HTMLElement>("body > footer");

    if (!footer) {
      return;
    }

    footer.style.display = "none";
    void footer.offsetHeight; // reading offsetHeight forces layout
    footer.style.display = "";
  }).observe(document.documentElement);
}
