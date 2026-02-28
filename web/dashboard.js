(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Analytic Overview',
    activeNav: 'dashboard',
    contentHtml: `
      <section class="kpi-grid">
        <article class="kpi-card"><span>Income</span><strong>$72,428</strong><small>+12% vs last month</small></article>
        <article class="kpi-card"><span>Orders</span><strong>24,210</strong><small>+8% vs last month</small></article>
        <article class="kpi-card"><span>Profit</span><strong>$46,787</strong><small>+10% vs last month</small></article>
        <article class="kpi-card"><span>Expenses</span><strong>$25,641</strong><small>-3% vs last month</small></article>
      </section>

      <section class="dash-grid">
        <section class="dash-left">
          <article class="dash-card">
            <div class="dash-card-head">
              <h3>Statistics</h3>
              <span class="pill">Weekly</span>
            </div>
            <div class="chart-block"></div>
          </article>

          <article class="dash-card">
            <div class="dash-card-head">
              <h3>Transactions</h3>
              <span class="pill">Latest</span>
            </div>
            <table class="tx-table">
              <thead><tr><th>Product</th><th>Customer</th><th>Status</th><th>Total</th></tr></thead>
              <tbody>
                <tr><td>School Diary</td><td>Arun</td><td><span class="pill">Processing</span></td><td>$94.00</td></tr>
                <tr><td>Fee Invoice</td><td>Jatin</td><td><span class="pill">Paid</span></td><td>$340.00</td></tr>
                <tr><td>Transport Card</td><td>Sneha</td><td><span class="pill">Pending</span></td><td>$66.00</td></tr>
              </tbody>
            </table>
          </article>
        </section>

        <aside class="dash-right">
          <article class="dash-card">
            <div class="dash-card-head"><h3>Recent Search</h3></div>
            <div class="mini-list"><div>Attendance Today</div><div>Fee Pending</div><div>Bus Route Alerts</div></div>
          </article>
        </aside>
      </section>
    `
  });

  (async () => {
    await window.GGShell.boot();
  })();
})();
