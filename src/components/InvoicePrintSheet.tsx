import logoUrl from '../assets/vitamed-logo.jpeg'
import type { Invoice } from '../types/api'
import { formatAmount, formatDate, formatNumber } from '../lib/format'
import { amountInWords } from '../lib/numberToWords'

interface InvoicePrintSheetProps {
  invoice: Invoice
}

const MIN_ITEM_ROWS = 10

export function InvoicePrintSheet({ invoice }: InvoicePrintSheetProps) {
  const blankRows = Math.max(0, MIN_ITEM_ROWS - invoice.items.length)
  const displayInvoiceNumber =
    invoice.trashOriginalNumber ?? invoice.invoiceNumber
  return (
    <article className="invoice-sheet">
      <header className="invoice-header">
        <img
          src={logoUrl}
          alt="VitaMed Pvt. Ltd. logo"
          className="invoice-logo"
        />
        <div className="invoice-company">
          <h1>{invoice.sellerName}</h1>
          <p>{invoice.sellerAddress}</p>
          {invoice.sellerVat && <p>VAT No.: {invoice.sellerVat}</p>}
        </div>
      </header>

      <div className="invoice-rule" />

      <h2 className="invoice-title">Tax Invoice</h2>

      {(invoice.returnedAt || invoice.trashedAt) && (
        <div className="invoice-status-stamp">
          <strong>
            {invoice.returnedAt ? 'RETURNED / CANCELLED' : 'TRASHED COPY'}
          </strong>
          <span>
            {invoice.returnedAt
              ? `Returned ${formatDate(invoice.returnedAt)}`
              : invoice.trashedAt
                ? `Trashed ${formatDate(invoice.trashedAt)}`
                : ''}
            {invoice.returnReason
              ? ` · ${invoice.returnReason}`
              : invoice.trashReason
                ? ` · ${invoice.trashReason}`
                : ''}
          </span>
        </div>
      )}

      <div className="invoice-meta">
        <div className="invoice-meta-item">
          <span className="invoice-meta-label">Invoice No.:</span>
          <span className="invoice-meta-value">{displayInvoiceNumber}</span>
        </div>
        <div className="invoice-meta-item invoice-meta-right">
          <span className="invoice-meta-label">Date:</span>
          <span className="invoice-meta-value">
            {formatDate(invoice.createdAt)}
          </span>
        </div>
      </div>

      <div className="invoice-seller">
        <p className="invoice-seller-name">{invoice.sellerName}</p>
        <p>Address: {invoice.sellerAddress}</p>
        {invoice.sellerVat && <p>VAT No.: {invoice.sellerVat}</p>}
        {invoice.sellerPhone && <p>Phone: {invoice.sellerPhone}</p>}
      </div>

      <section className="invoice-buyer">
        <h3 className="invoice-section-title">Buyer Details</h3>
        <table className="invoice-buyer-table">
          <tbody>
            <tr>
              <th scope="row">Buyer Name:</th>
              <td>{invoice.customerName}</td>
            </tr>
            <tr>
              <th scope="row">Company Name:</th>
              <td>{invoice.companyName}</td>
            </tr>
            <tr>
              <th scope="row">Buyer Type:</th>
              <td>{invoice.customerType || 'Unspecified'}</td>
            </tr>
            <tr>
              <th scope="row">Address:</th>
              <td>{invoice.customerAddress || '\u00A0'}</td>
            </tr>
            <tr>
              <th scope="row">PAN / VAT No.:</th>
              <td>{invoice.vatNumber || '\u00A0'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <div className="invoice-intro">
        <p className="invoice-subject">
          Subject: Tax Invoice for Supply of Goods
        </p>
        <p>Dear Sir/Madam,</p>
        <p>
          We hereby submit our tax invoice for the following goods supplied to
          your organization.
        </p>
      </div>

      <table className="invoice-items">
        <colgroup>
          <col style={{ width: '7%' }} />
          <col style={{ width: '52%' }} />
          <col style={{ width: '9%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '17%' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">SN</th>
            <th scope="col">Particulars</th>
            <th scope="col">Qty</th>
            <th scope="col">Rate (Rs.)</th>
            <th scope="col">Amount (Rs.)</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={item.id}>
              <td className="invoice-center">{index + 1}</td>
              <td>{item.productName}</td>
              <td className="invoice-center">{formatNumber(item.quantity)}</td>
              <td className="invoice-number">{formatAmount(item.unitPrice)}</td>
              <td className="invoice-number">{formatAmount(item.lineTotal)}</td>
            </tr>
          ))}
          {Array.from({ length: blankRows }, (_, index) => (
            <tr key={`blank-${index}`} className="invoice-blank-row">
              <td className="invoice-center">
                {invoice.items.length + index + 1}
              </td>
              <td>&nbsp;</td>
              <td>&nbsp;</td>
              <td>&nbsp;</td>
              <td>&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="invoice-totals">
        <div className="invoice-totals-row">
          <span className="invoice-totals-label">SUB-TOTAL:</span>
          <span className="invoice-totals-value">
            {formatAmount(invoice.subtotal)}
          </span>
        </div>
        <div className="invoice-totals-row">
          <span className="invoice-totals-label">
            VAT ({invoice.vatRate}%):
          </span>
          <span className="invoice-totals-value">
            {formatAmount(invoice.vatAmount)}
          </span>
        </div>
        <div className="invoice-totals-row invoice-totals-grand">
          <span className="invoice-totals-label">GRAND TOTAL:</span>
          <span className="invoice-totals-value">
            {formatAmount(invoice.totalAmount)}
          </span>
        </div>
      </div>

      <div className="invoice-words">
        <p className="invoice-words-label">Amount in Words:</p>
        <p className="invoice-words-value">
          {amountInWords(invoice.totalAmount)}
        </p>
      </div>

      <p className="invoice-note">
        Kindly acknowledge receipt of this invoice and arrange payment
        accordingly. Thank you for your business.
      </p>

      <p className="invoice-closing">Yours sincerely,</p>

      <div className="invoice-signatures">
        <div>
          <p>Signature:</p>
          <p className="invoice-signature-name">Name:</p>
        </div>
        <div>
          <p>Receiver&apos;s Signature:</p>
          <p className="invoice-signature-name">Name:</p>
        </div>
      </div>
    </article>
  )
}
