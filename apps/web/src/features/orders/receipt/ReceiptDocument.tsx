import type { BusinessProfileResponse, OrderResponse } from "@pedidos/shared";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { toReceiptViewModel, type ReceiptViewModel } from "./receipt-view-model";

/*
 * Layout of the paper receipt No. 3260 (an A4 Excel export), in PDF points. The page keeps a
 * 26pt side margin; the top padding leaves room for the continuation header of later pages.
 */
const SIDE = 26;
const TOP = 64;
const BOTTOM = 96;
const RULE_COLOR = "#4a3a32";
const BAND_COLOR = "#d9d9d9";
const FONT_SIZE = 8.5;

/** Widths of ART. | DETALLE DE PRODUCTOS | CANTIDAD | P. UNITARIO | P. TOTAL (sum = 546pt). */
const COLUMNS = { code: 68, description: 248, quantity: 72, unitPrice: 87, total: 71 } as const;

const styles = StyleSheet.create({
  page: {
    paddingTop: TOP,
    paddingBottom: BOTTOM,
    paddingHorizontal: SIDE,
    fontFamily: "Helvetica",
    fontSize: FONT_SIZE,
    color: "#000000",
  },
  bold: { fontFamily: "Helvetica-Bold" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  logo: { width: 80, height: 52, marginLeft: 26, objectFit: "contain" },
  logoText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 26,
    color: "#6d6e71",
    marginLeft: 36,
    marginBottom: 12,
  },
  title: { fontFamily: "Helvetica-Bold", fontSize: 9, marginBottom: 4 },
  rule: { borderBottomWidth: 1.5, borderBottomColor: RULE_COLOR, marginTop: 6 },
  business: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 9,
    paddingBottom: 9,
    paddingLeft: 2,
  },
  numbering: { width: 90, marginRight: 22 },
  seller: { marginTop: 3 },
  labelled: { flexDirection: "row" },
  numberingLabel: { width: 34, textAlign: "right", marginRight: 3, fontFamily: "Helvetica-Bold" },
  customer: { flexDirection: "row", paddingTop: 10, paddingLeft: 2 },
  customerFields: { width: 318 },
  customerLabel: { width: 68, fontFamily: "Helvetica-Bold" },
  paymentLabel: {
    fontFamily: "Helvetica-Bold",
    marginTop: 3,
    paddingLeft: 2,
    paddingBottom: 1,
  },
  paymentRule: { flexDirection: "row", justifyContent: "space-between" },
  thinRule: { borderBottomWidth: 0.75, borderBottomColor: "#000000" },
  tableHeader: {
    flexDirection: "row",
    borderWidth: 1.5,
    borderColor: "#000000",
    marginTop: 7,
    height: 30,
  },
  headerCell: {
    fontFamily: "Helvetica-Bold",
    textAlign: "center",
    paddingTop: 10,
    borderRightWidth: 1.5,
    borderRightColor: "#000000",
  },
  /*
   * Rows grow with their content: a product name that wraps adds lines instead of overlapping the
   * next row. A one-line row keeps the 12.6pt pitch of receipt 3260 (2pt + one 9.35pt text line +
   * 1.25pt) with its text where it always was; the other cells stay vertically centered.
   */
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 12.6,
    paddingTop: 2,
    paddingBottom: 1.25,
  },
  cell: { textAlign: "center" },
  /** Keeps long names inside their column so a wrapped line never runs into ART. or CANTIDAD. */
  description: { textAlign: "center", paddingHorizontal: 3 },
  money: { flexDirection: "row", justifyContent: "space-between", paddingLeft: 7, paddingRight: 4 },
  totalBox: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8 },
  total: {
    flexDirection: "row",
    justifyContent: "flex-end",
    width: COLUMNS.unitPrice + COLUMNS.total,
    borderBottomWidth: 1,
    borderBottomColor: RULE_COLOR,
    paddingBottom: 2,
    paddingRight: 4,
  },
  totalLabel: { fontFamily: "Helvetica-Bold", marginRight: 22 },
  band: {
    position: "absolute",
    left: SIDE,
    right: SIDE,
    bottom: 60,
    height: 13,
    backgroundColor: BAND_COLOR,
  },
  continuation: { position: "absolute", top: 12, left: SIDE, right: SIDE },
  continuationTitle: { marginBottom: 2 },
  pageCounter: { position: "absolute", top: 12, right: SIDE, textAlign: "right" },
});

interface ReceiptDocumentProps {
  readonly order: OrderResponse;
  readonly profile: BusinessProfileResponse;
  /** Logo image (URL in the browser, file path in Node); `null` prints a text header instead. */
  readonly logoSrc: string | null;
}

/** Wholesale receipt reproducing the layout of the paper receipt No. 3260 (A4 portrait). */
export function ReceiptDocument({ order, profile, logoSrc }: ReceiptDocumentProps) {
  const receipt = toReceiptViewModel(order, profile);
  return (
    <Document title={`Recibo ${receipt.number}`} author={receipt.business.name} language="es-AR">
      <Page size="A4" orientation="portrait" style={styles.page}>
        <ContinuationHeader receipt={receipt} />
        {/* A top-level `Text` render prop: only there does react-pdf pass `totalPages`. */}
        <Text
          style={styles.pageCounter}
          fixed
          render={({ pageNumber, totalPages }) =>
            pageNumber > 1 ? `Página ${pageNumber} de ${totalPages}` : ""
          }
        />

        <View style={styles.top}>
          {logoSrc ? (
            <Image src={logoSrc} style={styles.logo} />
          ) : (
            <Text style={styles.logoText}>grido</Text>
          )}
          <Text style={styles.title}>RECIBO</Text>
        </View>
        <View style={styles.rule} />

        <View style={styles.business}>
          <View>
            <Text style={styles.bold}>{receipt.business.name}</Text>
            <Text>{receipt.business.address}</Text>
            {receipt.seller ? <Text style={styles.seller}>VENDEDOR: {receipt.seller}</Text> : null}
          </View>
          <View style={styles.numbering}>
            <View style={styles.labelled}>
              <Text style={styles.numberingLabel}>FECHA</Text>
              <Text>{receipt.date}</Text>
            </View>
            <View style={styles.labelled}>
              <Text style={styles.numberingLabel}>N°</Text>
              <Text>{receipt.number}</Text>
            </View>
          </View>
        </View>
        <View style={{ ...styles.rule, marginTop: 0 }} />

        <View style={styles.customer}>
          <View style={styles.customerFields}>
            <CustomerField label="CLIENTE" value={receipt.customer.name} />
            <CustomerField label="DIRECCION" value={receipt.customer.address} bold />
            <CustomerField label="LOCALIDAD" value={receipt.customer.locality} />
            <CustomerField label="C.P" value={receipt.customer.postalCode} />
          </View>
          <View>
            <Text style={styles.bold}>OBSERVACION</Text>
            {receipt.observation ? <Text>{receipt.observation}</Text> : null}
          </View>
        </View>

        <Text style={styles.paymentLabel}>METODO DE PAGO</Text>
        <SplitRule leftWidth={321} />
        <Text style={{ ...styles.paymentLabel, marginTop: 2 }}>{receipt.paymentMethod}</Text>
        <SplitRule leftWidth={385} />

        <TableHeader />
        {receipt.lines.map((line) => (
          // `wrap={false}`: a row moves to the next page whole, it is never split between pages.
          <View key={line.key} style={styles.row} wrap={false}>
            <Text style={{ ...styles.cell, width: COLUMNS.code }}>{line.code}</Text>
            <Text style={{ ...styles.description, width: COLUMNS.description }}>
              {line.description}
            </Text>
            <Text style={{ ...styles.cell, width: COLUMNS.quantity }}>{line.quantity}</Text>
            <Money amount={line.unitPrice} width={COLUMNS.unitPrice} />
            <Money amount={line.total} width={COLUMNS.total} />
          </View>
        ))}

        {/* Pushes TOTAL to the bottom of the last page, like the paper receipt. */}
        <View style={{ flexGrow: 1 }} />
        <View style={styles.totalBox} wrap={false}>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>TOTAL</Text>
            <Text style={styles.bold}>{receipt.total}</Text>
          </View>
        </View>

        <View style={styles.band} fixed />
      </Page>
    </Document>
  );
}

function CustomerField({
  label,
  value,
  bold = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly bold?: boolean;
}) {
  return (
    <View style={styles.labelled}>
      <Text style={styles.customerLabel}>{label}</Text>
      <Text style={bold ? styles.bold : {}}>{value}</Text>
    </View>
  );
}

/** Two rules side by side with a small gap, as the spreadsheet draws them under the payment rows. */
function SplitRule({ leftWidth }: { readonly leftWidth: number }) {
  return (
    <View style={styles.paymentRule}>
      <View style={{ ...styles.thinRule, width: leftWidth }} />
      <View style={{ ...styles.thinRule, flexGrow: 1, marginLeft: 3 }} />
    </View>
  );
}

function TableHeader() {
  return (
    <View style={styles.tableHeader} wrap={false}>
      <Text style={{ ...styles.headerCell, width: COLUMNS.code }}>ART.</Text>
      <Text style={{ ...styles.headerCell, width: COLUMNS.description }}>DETALLE DE PRODUCTOS</Text>
      <Text style={{ ...styles.headerCell, width: COLUMNS.quantity }}>CANTIDAD</Text>
      <Text style={{ ...styles.headerCell, width: COLUMNS.unitPrice }}>P. UNITARIO</Text>
      <Text style={{ ...styles.headerCell, width: COLUMNS.total - 3, borderRightWidth: 0 }}>
        P. TOTAL
      </Text>
    </View>
  );
}

/** `$` at the left edge of the column and the amount right-aligned, like the spreadsheet. */
function Money({ amount, width }: { readonly amount: string; readonly width: number }) {
  return (
    <View style={{ ...styles.money, width }}>
      <Text>$</Text>
      <Text>{amount}</Text>
    </View>
  );
}

/**
 * Repeated on every page after the first: receipt number, date and the column headers, so a long
 * order reads as one table. It sits in the top padding, outside the flow; the page counter is a
 * separate fixed `Text` (see `ReceiptDocument`) because a `Text` nested in a `View` render prop
 * never receives the total page count and printed nothing.
 */
function ContinuationHeader({ receipt }: { readonly receipt: ReceiptViewModel }) {
  return (
    <View
      style={styles.continuation}
      fixed
      render={({ pageNumber }) =>
        pageNumber > 1 ? (
          <>
            <Text style={{ ...styles.bold, ...styles.continuationTitle }}>
              RECIBO N° {receipt.number} - {receipt.date}
            </Text>
            <TableHeader />
          </>
        ) : null
      }
    />
  );
}
