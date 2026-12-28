// Mobile budgets from the owner's quality bar. INP needs real input, so lab runs use Total Blocking Time as its proxy.
export const budgets = {
  performance: 0.9,
  lcpMs: 2500,
  cls: 0.1,
  inpProxyTbtMs: 200,
};

export const pages = ['/en', '/en/products', '/en/products/dog-food', '/ar'];

export function judge(report) {
  const audits = report.audits;
  const results = {
    performance: report.categories.performance.score,
    lcpMs: audits['largest-contentful-paint'].numericValue,
    cls: audits['cumulative-layout-shift'].numericValue,
    inpProxyTbtMs: audits['total-blocking-time'].numericValue,
  };
  const failures = [];
  if (results.performance < budgets.performance) failures.push(`performance ${results.performance} < ${budgets.performance}`);
  if (results.lcpMs >= budgets.lcpMs) failures.push(`LCP ${Math.round(results.lcpMs)}ms >= ${budgets.lcpMs}ms`);
  if (results.cls >= budgets.cls) failures.push(`CLS ${results.cls} >= ${budgets.cls}`);
  if (results.inpProxyTbtMs >= budgets.inpProxyTbtMs) failures.push(`TBT ${Math.round(results.inpProxyTbtMs)}ms >= ${budgets.inpProxyTbtMs}ms`);
  return { results, failures };
}
