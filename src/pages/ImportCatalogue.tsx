import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet, Upload, CheckCircle2, Loader2 } from "lucide-react";
import api from "../lib/api";
import "../styles/products.css";

type PreviewProduct = { name: string; price: number; stock: number; category?: string | null; description?: string | null; imageUrl?: string | null };
type ReviewRow = { id: number; selected: boolean; name: string; price: string; stock: string; category: string; description: string; imageUrl: string; imageFile?: File };
type ImportResult = { imported: number; skipped: number; total: number };
const FILE_LIMIT = 15 * 1024 * 1024;
const IMAGE_LIMIT = 5 * 1024 * 1024;
const extensions = /\.(csv|xls|xlsx|pdf|doc|docx|txt)$/i;
const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function errorMessage(error: unknown, fallback: string) {
  const e = error as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || fallback;
}
function validRow(row: ReviewRow) {
  const price = Number(row.price), stock = Number(row.stock);
  let imageValid = true;
  if (row.imageUrl && !row.imageFile) {
    try {
      const url = new URL(row.imageUrl);
      imageValid = url.protocol === "https:" && !url.username && !url.password && row.imageUrl.length <= 2048;
    } catch { imageValid = false; }
  }
  return Boolean(row.name.trim()) && row.name.trim().length <= 200 && row.category.length <= 150 && row.description.length <= 1000 &&
    row.price.trim() !== "" && Number.isFinite(price) && price > 0 && price <= 1e12 &&
    row.stock.trim() !== "" && Number.isInteger(stock) && stock >= 0 && stock <= 2147483647 && imageValid;
}
function downloadTemplate() {
  const csv = "name,price,stock,category,description,image_url\nSample product,299,10,Accessories,Product description,\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = "hypnate-catalogue-template.csv"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ImportCatalogue: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [invalid, setInvalid] = useState(0);
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const lock = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = rows.filter(row => row.selected);
  const allValid = selected.length > 0 && selected.every(validRow);
  const patch = (id: number, change: Partial<ReviewRow>) => setRows(current => current.map(row => row.id === id ? { ...row, ...change } : row));

  function chooseFile(next?: File) {
    if (!next || lock.current) return;
    setError(""); setRows([]); setInvalid(0); setResult(null); setFile(null);
    if (!extensions.test(next.name) || next.size > FILE_LIMIT || !next.size) {
      setError("Select a CSV, Excel, PDF, Word or text file up to 15 MB.");
      return;
    }
    setFile(next);
  }

  async function preview() {
    if (!file || lock.current) return;
    lock.current = true; setBusy("preview"); setError(""); setRows([]); setInvalid(0); setResult(null);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await api.post<{ products: PreviewProduct[]; invalid: number }>("/api/products/catalog/preview", data, {
        headers: { "Content-Type": "multipart/form-data" }, timeout: 120000,
      });
      const products = response.data.products;
      if (!Array.isArray(products) || !products.length) throw new Error("No products found");
      setRows(products.map((p, id) => ({
        id, selected: true, name: p.name, price: String(p.price), stock: String(p.stock ?? 0),
        category: p.category ?? "", description: p.description ?? "", imageUrl: p.imageUrl ?? "",
      })));
      setInvalid(response.data.invalid || 0);
    } catch (err) { setError(errorMessage(err, "Could not preview this catalogue. Check the file and try again.")); }
    finally { lock.current = false; setBusy(null); }
  }

  function chooseImage(row: ReviewRow, imageFile?: File) {
    if (!imageFile) return;
    if (!imageTypes.includes(imageFile.type) || !imageFile.size || imageFile.size > IMAGE_LIMIT) {
      setError("Product images must be JPEG, PNG, WebP or GIF and at most 5 MB.");
      return;
    }
    setError(""); patch(row.id, { imageFile });
  }

  async function confirmImport() {
    if (!allValid || lock.current) return;
    lock.current = true; setBusy("import"); setError(""); setProgress("");
    try {
      const products: PreviewProduct[] = [];
      for (let index = 0; index < selected.length; index++) {
        const row = selected[index];
        let imageUrl = row.imageUrl.trim() || null;
        if (row.imageFile) {
          setProgress(`Uploading product image ${index + 1} of ${selected.length}…`);
          const fd = new FormData(); fd.append("file", row.imageFile);
          const upload = await api.post<{ url: string }>("/api/products/upload?mode=cloud", fd, {
            headers: { "Content-Type": "multipart/form-data" }, timeout: 60000,
          });
          if (!upload.data.url) throw new Error("Image upload failed");
          imageUrl = upload.data.url;
          patch(row.id, { imageUrl, imageFile: undefined });
        }
        products.push({ name: row.name.trim(), price: Number(row.price), stock: Number(row.stock),
          category: row.category.trim() || null, description: row.description.trim() || null, imageUrl });
      }
      setProgress("Saving selected products…");
      const response = await api.post<ImportResult>("/api/products/catalog/import", { products }, { timeout: 60000 });
      if (typeof response.data.imported !== "number" || typeof response.data.skipped !== "number") throw new Error("Import could not be confirmed");
      setResult(response.data);
    } catch (err) { setError(errorMessage(err, "Import could not be confirmed. Check the catalogue before retrying. Matching products will be skipped.")); }
    finally { setBusy(null); setProgress(""); lock.current = false; }
  }

  return (
    <div className="prod-root prod-visible catalogue-root">
      <Link to="/products" className="catalogue-back"><ArrowLeft size={16} /> Products</Link>
      <div className="catalogue-heading"><div><h1 className="prod-title">Upload Catalogue</h1><p className="prod-sub">Import products in bulk without replacing your existing catalogue.</p></div>
        <button type="button" className="catalogue-secondary" onClick={downloadTemplate} disabled={Boolean(busy)}><FileSpreadsheet size={16} /> CSV template</button>
      </div>
      {error && <div className="catalogue-error" role="alert">{error}</div>}
      {result ? (
        <section className="catalogue-card catalogue-result" role="status">
          <CheckCircle2 size={38} /><h2>Import complete</h2>
          <p>{result.imported} products added · {result.skipped} matching products skipped.</p>
          <Link className="prod-add-btn" to="/products">View products</Link>
          <button className="catalogue-secondary" type="button" onClick={() => { setFile(null); setRows([]); setInvalid(0); setResult(null); }}>Import another catalogue</button>
        </section>
      ) : <>
        <section className="catalogue-card">
          <h2>1. Select a catalogue</h2>
          <div className="catalogue-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); chooseFile(e.dataTransfer.files[0]); }}>
            <Upload size={27} />
            <strong>{file ? file.name : "Drop your catalogue here"}</strong>
            <span>CSV, XLSX, XLS, PDF, DOCX, DOC, TXT · Up to 15 MB · 500 products</span>
            <input ref={inputRef} aria-label="Catalogue file" type="file" accept=".csv,.xls,.xlsx,.pdf,.doc,.docx,.txt" disabled={Boolean(busy)} onChange={e => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} className="catalogue-file-input" />
            <button className="catalogue-secondary" type="button" disabled={Boolean(busy)} onClick={() => inputRef.current?.click()}>{file ? "Change file" : "Browse files"}</button>
          </div>
          <p className="catalogue-note">Documents use AI text extraction. Embedded photos are not automatically extracted; attach images to reviewed products below. Check extracted information before importing.</p>
          <button type="button" className="prod-add-btn catalogue-primary" disabled={!file || Boolean(busy)} onClick={preview}>{busy === "preview" ? <><Loader2 size={15} className="catalogue-spin" /> Reading catalogue…</> : "Preview products"}</button>
        </section>
        {rows.length > 0 && <section className="catalogue-card">
          <div className="catalogue-review-header"><div><h2>2. Review products</h2><p className="catalogue-note">{selected.length} of {rows.length} selected. Matching name and category records are skipped, not overwritten.</p></div>
            <label className="catalogue-select-all"><input type="checkbox" checked={selected.length === rows.length} disabled={Boolean(busy)} onChange={e => setRows(current => current.map(row => ({ ...row, selected: e.target.checked })))} /> Select all</label>
          </div>
          {invalid > 0 && <p className="catalogue-warning" role="status">{invalid} invalid rows were skipped. Fix the source file and preview again to include them.</p>}
          <div className="catalogue-rows">
            {rows.map((row, index) => <article className="catalogue-row" key={row.id}>
              <label className="catalogue-row-select"><input type="checkbox" aria-label={`Select product ${index + 1}`} checked={row.selected} disabled={Boolean(busy)} onChange={e => patch(row.id, { selected: e.target.checked })} /> Product {index + 1}</label>
              <div className="catalogue-fields">
                <label>Name<input aria-label={`Name ${index + 1}`} maxLength={200} value={row.name} disabled={Boolean(busy)} onChange={e => patch(row.id, { name: e.target.value })} /></label>
                <label>Category<input maxLength={150} value={row.category} disabled={Boolean(busy)} onChange={e => patch(row.id, { category: e.target.value })} /></label>
                <label>Price<input aria-label={`Price ${index + 1}`} type="number" min="0.01" step="0.01" value={row.price} disabled={Boolean(busy)} onChange={e => patch(row.id, { price: e.target.value })} /></label>
                <label>Stock<input type="number" min="0" step="1" value={row.stock} disabled={Boolean(busy)} onChange={e => patch(row.id, { stock: e.target.value })} /></label>
                <label className="catalogue-wide">Description<textarea maxLength={1000} rows={2} value={row.description} disabled={Boolean(busy)} onChange={e => patch(row.id, { description: e.target.value })} /></label>
                <label className="catalogue-wide">Image URL (optional)<input type="url" maxLength={2048} placeholder="https://…" value={row.imageUrl} disabled={Boolean(busy)} onChange={e => patch(row.id, { imageUrl: e.target.value, imageFile: undefined })} /></label>
                <label className="catalogue-wide">Upload product photo (optional)<input aria-label={`Image for product ${index + 1}`} type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={Boolean(busy)} onChange={e => { chooseImage(row, e.target.files?.[0]); e.target.value = ""; }} /></label>
                {row.imageFile && <div className="catalogue-file-name">{row.imageFile.name} <button type="button" disabled={Boolean(busy)} onClick={() => patch(row.id, { imageFile: undefined })}>Remove</button></div>}
              </div>
              {row.selected && !validRow(row) && <p className="catalogue-error">Check the required name, positive price, stock and HTTPS image URL.</p>}
            </article>)}
          </div>
          <p className="catalogue-note">Uploaded photos use Hypnate media storage. Existing HTTPS image links remain external.</p>
          {progress && <p role="status" className="catalogue-note">{progress}</p>}
          <button type="button" className="prod-add-btn catalogue-primary" disabled={!allValid || Boolean(busy)} onClick={confirmImport}>{busy === "import" ? <><Loader2 className="catalogue-spin" size={15} /> Importing…</> : `Import ${selected.length} product${selected.length === 1 ? "" : "s"}`}</button>
        </section>}
      </>}
    </div>
  );
};
