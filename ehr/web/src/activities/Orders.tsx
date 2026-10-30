import { Check, PenLine, Send } from 'lucide-react';
import { useState } from 'react';
import type { Order } from '@app/contracts';
import { SummaryBar } from '@app/ui';
import { groupBy, nameOf, type ViewProps } from '../chartData';
import { formatShort } from '../format';
import { Empty, OrderDetail, RecordBrowser, SectionHeader, StatusTag, needsCosign, orderStatusLabel } from './shared';

const categoryOrder = ['Admission', 'Code Status', 'Medications', 'IV Fluids & Infusions', 'Nursing', 'Diet', 'Activity', 'Labs', 'Imaging', 'Cardiology', 'Consults', 'Therapy', 'Surgery', 'Discharge'];
const byCategory = (a: Order, b: Order) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category) || b.orderedAt.localeCompare(a.orderedAt);
const reviewFilters: [string, (order: Order) => boolean][] = [
  ['All', () => true], ['Active', (order) => order.status === 'active'], ['Pended', (order) => order.status === 'pended'],
  ['Signed & held', (order) => order.status === 'signed-held'], ['Completed', (order) => order.status === 'completed'], ['Discontinued', (order) => order.status === 'discontinued'],
];

// Signing, cosigning and releasing only change this screen; the demo API does not persist orders.
export function Orders({ chart, practitioners, subtab }: ViewProps) {
  const [signed, setSigned] = useState<string[]>([]);
  const [filter, setFilter] = useState('All');
  const name = (id: string) => nameOf(practitioners, id);
  const columns = [
    { label: 'Order', render: (row: Order) => <><strong>{row.display}</strong><small>{row.detail}</small></>, className: 'cell-clamp' },
    { label: 'Priority', render: (row: Order) => row.priority === 'Routine' ? 'Routine' : <StatusTag status="due" label={row.priority} /> },
    { label: 'Ordered by', render: (row: Order) => <>{name(row.orderedById)}<small>{formatShort(row.orderedAt)}</small></> },
  ];
  const sign = (orders: Order[]) => setSigned((current) => [...current, ...orders.map((order) => order.id)]);

  if (subtab === 'Orders') {
    const rows = chart.orders.filter((order) => order.status === 'active').sort(byCategory);
    return <><SummaryBar label="Active orders">{rows.length} active orders · grouped by category</SummaryBar>
      <RecordBrowser key={subtab} rows={rows} group={(row) => row.category} columns={columns} detail={(row) => <OrderDetail order={row} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Cosign') {
    const rows = chart.orders.filter(needsCosign);
    const pending = rows.filter((order) => !signed.includes(order.id));
    return <><SummaryBar label="Cosign">Verbal, phone and protocol orders awaiting the ordering provider’s signature</SummaryBar>
      {rows.length === 0 ? <Empty title="No orders need cosign" /> : <>
        <div className="action-bar"><span>{pending.length} of {rows.length} awaiting cosign</span><button className="primary" disabled={pending.length === 0} onClick={() => sign(pending)}><PenLine size={14} /> Cosign all</button></div>
        <table className="flat-table"><thead><tr><th>ORDER</th><th>TYPE</th><th>ENTERED BY</th><th>ORDERING PROVIDER</th><th /></tr></thead><tbody>{rows.map((order) => <tr key={order.id}>
          <td><strong>{order.display}</strong><small>{order.detail}</small></td>
          <td><StatusTag status="neutral" label={`${order.mode[0].toUpperCase()}${order.mode.slice(1)} order`} /></td>
          <td>{name(order.enteredById)}<small>{formatShort(order.orderedAt)}</small></td>
          <td>{name(order.orderedById)}</td>
          <td>{signed.includes(order.id) ? <StatusTag status="signed" label="Cosigned" /> : <button onClick={() => sign([order])}><PenLine size={13} /> Cosign</button>}</td>
        </tr>)}</tbody></table>
      </>}</>;
  }
  if (subtab === 'Sign Orders') {
    const rows = chart.orders.filter((order) => order.status === 'pended').sort(byCategory);
    const pending = rows.filter((order) => !signed.includes(order.id));
    return <><SummaryBar label="Sign Orders">Pended orders waiting for signature</SummaryBar>
      {rows.length === 0 ? <Empty title="No pended orders" /> : <div className="order-cart">
        {groupBy(rows, (order) => order.category).map(([category, orders]) => <section key={category}><SectionHeader title={category} count={orders.length} />
          <ul>{orders.map((order) => <li key={order.id} className={signed.includes(order.id) ? 'cart-signed' : undefined}>
            <div><strong>{order.display}</strong><span>{order.detail}</span><small>Pended by {name(order.enteredById)} · {formatShort(order.orderedAt)}</small></div>
            {signed.includes(order.id) ? <StatusTag status="signed" label="Signed" /> : <StatusTag status="pended" />}
          </li>)}</ul>
        </section>)}
        <div className="action-bar"><span>{pending.length} order{pending.length === 1 ? '' : 's'} to sign · ordering provider {name(rows[0].orderedById)}</span><button className="primary" disabled={pending.length === 0} onClick={() => sign(pending)}><Check size={14} /> Sign orders</button></div>
      </div>}</>;
  }
  if (subtab === 'Order Review') {
    const match = reviewFilters.find(([label]) => label === filter)![1];
    const rows = chart.orders.filter(match);
    return <><SummaryBar label="Order Review">Every order this patient has, newest first</SummaryBar>
      <div className="filter-chips" role="group" aria-label="Order status filter">{reviewFilters.map(([label, test]) => <button key={label} className={label === filter ? 'chip-selected' : undefined} aria-pressed={label === filter} onClick={() => setFilter(label)}>{label} <span>{chart.orders.filter(test).length}</span></button>)}</div>
      <RecordBrowser key={filter} rows={rows} empty="No orders match this filter" columns={[
        { label: 'Ordered', render: (row) => formatShort(row.orderedAt) },
        { label: 'Order', render: (row) => <><strong>{row.display}</strong><small>{row.category}</small></>, className: 'cell-clamp' },
        { label: 'Status', render: (row) => <StatusTag status={row.status} label={orderStatusLabel[row.status]} /> },
        { label: 'Ordered by', render: (row) => name(row.orderedById) },
      ]} detail={(row) => <OrderDetail order={row} practitioners={practitioners} />} /></>;
  }
  if (subtab === 'Signed & Held') {
    const rows = chart.orders.filter((order) => order.status === 'signed-held').sort(byCategory);
    return <><SummaryBar label="Signed & Held">Signed orders that activate when the patient reaches a phase of care</SummaryBar>
      {rows.length === 0 ? <Empty title="No signed and held orders" /> : groupBy(rows, (order) => order.releaseOn ?? 'Unspecified').map(([release, orders]) => {
        const released = orders.every((order) => signed.includes(order.id));
        return <section key={release} className="order-cart">
          <SectionHeader title={`Release on: ${release}`} count={orders.length}>{released ? <StatusTag status="active" label="Released" /> : <button className="primary" onClick={() => sign(orders)}><Send size={14} /> Release {orders.length} orders</button>}</SectionHeader>
          <ul>{orders.map((order) => <li key={order.id}><div><strong>{order.display}</strong><span>{order.detail}</span><small>{order.category} · signed by {name(order.orderedById)} {formatShort(order.orderedAt)}</small></div>{released ? <StatusTag status="active" label="Active" /> : <StatusTag status="signed-held" label="Held" />}</li>)}</ul>
        </section>;
      })}</>;
  }
  return null;
}
