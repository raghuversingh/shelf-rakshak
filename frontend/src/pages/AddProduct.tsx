import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, errMsg, dmy } from "../api";
import { z } from "zod";
import { Camera, Upload, RefreshCw, CheckCircle, AlertTriangle, Info } from "lucide-react";

const batchSchema = z.object({
  product_name: z.string().min(1, "Enter the product name"),
  quantity: z.number({ invalid_type_error: "Enter the quantity" }).int("Whole number only").positive("Must be more than 0"),
  purchase_price: z.number({ invalid_type_error: "Enter purchase price" }).min(0, "Cannot be negative"),
  expiry_date: z.string().min(1, "Select the expiry date"),
});

const empty = {
  product_name: "", category: "general", batch_number: "",
  quantity: "", purchase_price: "", expiry_date: "", distributor_id: "",
};

const CATEGORIES = ["general", "medicines", "supplements", "snacks", "beverages", "dairy", "personal care", "nutrition", "cosmetics", "other"];

export function AddProduct() {
  const nv = useNavigate();
  const { id } = useParams();
  const [orig, setOrig] = useState<any>(null);
  const [mode, setMode] = useState<"manual" | "camera">("manual");
  const [f, setF] = useState(empty);
  const [dists, setDists] = useState<any[]>([]);
  const [scan, setScan] = useState<any>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const vid = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  useEffect(() => {
    api.get("/distributors").then((r) => setDists(r.data));
    if (id) {
      api.get(`/batches/${id}`).then((r) => {
        const b = r.data;
        setOrig(b);
        setMode("manual");
        setF({
          product_name: b.product_name, category: b.category, batch_number: b.batch_number,
          quantity: String(b.quantity), purchase_price: String(b.purchase_price),
          expiry_date: b.expiry_date, distributor_id: b.distributor_id ? String(b.distributor_id) : "",
        });
      }).catch((e) => setErr(errMsg(e)));
    }
    return stopCam;
  }, []); // eslint-disable-line

  const set = (k: string, v: string) => {
    setF((p) => ({ ...p, [k]: v }));
    setFieldErr((p) => { const n = { ...p }; delete n[k]; return n; });
    if (k === "expiry_date") setConfirmed(false);
  };

  function stopCam() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamOn(false);
  }

  useEffect(() => {
    if (camOn && vid.current && stream.current) {
      vid.current.srcObject = stream.current;
    }
  }, [camOn]);

  async function startCam() {
    setErr("");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
      setCamOn(true);
    } catch {
      setErr("Camera unavailable. Upload a photo instead, or use manual entry.");
    }
  }

  async function send(blob: Blob) {
    setBusy(true); setErr("");
    const fd = new FormData();
    fd.append("file", blob, "pack.jpg");
    try {
      const r = await api.post("/scan", fd);
      setScan(r.data);
      setConfirmed(false);
      if (r.data.ocr_failed) setErr("Could not read the image. Enter details manually below.");
      if (r.data.suggested_expiry) set("expiry_date", r.data.suggested_expiry);
    } catch (e) { setErr(errMsg(e)); }
    finally { setBusy(false); }
  }

  function snap() {
    const v = vid.current;
    if (!v || !v.videoWidth || !v.videoHeight) {
      setErr("Camera is still starting — try again in a moment.");
      return;
    }
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) send(b); }, "image/jpeg", 0.9);
    stopCam();
  }

  async function save() {
    setErr(""); setFieldErr({});
    const parsed = batchSchema.safeParse({
      product_name: f.product_name.trim(),
      quantity: f.quantity === "" ? NaN : Number(f.quantity),
      purchase_price: f.purchase_price === "" ? NaN : Number(f.purchase_price),
      expiry_date: f.expiry_date,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { if (i.path[0]) errs[String(i.path[0])] = i.message; });
      setFieldErr(errs);
      setErr("Please fix the errors above.");
      return;
    }
    if (!confirmed) { setErr("Please tick the box to confirm the expiry date."); return; }
    setBusy(true);
    try {
      const body = {
        product_name: f.product_name.trim(), category: f.category, batch_number: f.batch_number,
        quantity: Number(f.quantity), purchase_price: Number(f.purchase_price),
        expiry_date: f.expiry_date, expiry_confirmed: true,
        distributor_id: f.distributor_id ? Number(f.distributor_id) : null,
        entry_method: orig?.entry_method ?? (scan ? "camera" : "manual"),
        ocr_text: orig ? orig.ocr_text : scan?.ocr_text ?? null,
        ocr_detected_date: orig ? orig.ocr_detected_date : scan?.suggested_expiry ?? null,
      };
      await (id ? api.put(`/batches/${id}`, body) : api.post("/batches", body));
      nv("/inventory");
    } catch (e) { setErr(errMsg(e)); }
    finally { setBusy(false); }
  }

  const field = (k: keyof typeof empty, label: string, type = "text", extra?: { step?: string; min?: number }) => (
    <div>
      <label className="label" htmlFor={k}>{label}</label>
      <input id={k} type={type} step={extra?.step} min={extra?.min} className={fieldErr[k] ? "input-err" : "input"}
        value={f[k]} onChange={(e) => set(k, e.target.value)} />
      {fieldErr[k] && <p className="field-err">{fieldErr[k]}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="section-title">{id ? "Edit batch" : "Add product"}</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          {id ? "Review and update this batch. Re-confirm the expiry date to save." : "Scan the packaging or enter details manually."}
        </p>
      </div>

      {/* Mode toggle (only on add, not edit) */}
      {!id && (
        <div className="grid grid-cols-2 gap-2">
          <button
            className={mode === "manual" ? "btn" : "btn-ghost"}
            onClick={() => { setMode("manual"); stopCam(); }}>
            Manual entry
          </button>
          <button
            className={mode === "camera" ? "btn" : "btn-ghost"}
            onClick={() => setMode("camera")}>
            <Camera size={16} /> Scan packaging
          </button>
        </div>
      )}

      {/* Existing batch info (edit mode) */}
      {orig && (
        <div className="card border-blue-200 bg-blue-50 space-y-1.5 text-sm">
          <div className="flex items-center gap-2 font-medium text-blue-900">
            <Info size={15} /> Batch record
          </div>
          <p className="text-stone-700">
            Entry: <b>{orig.entry_method}</b> · Status: <b>{orig.verification_status}</b>
            {orig.confirmed_at && ` · Confirmed ${new Date(orig.confirmed_at).toLocaleString("en-GB")}`}
          </p>
          {orig.ocr_detected_date && (
            <p className="text-stone-600">
              OCR detected: <b>{dmy(orig.ocr_detected_date)}</b> · Saved expiry: <b>{dmy(orig.expiry_date)}</b>
            </p>
          )}
          {orig.ocr_text && (
            <details>
              <summary className="cursor-pointer text-xs text-blue-700">View original OCR text</summary>
              <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-xs text-stone-700">{orig.ocr_text}</pre>
            </details>
          )}
          <p className="text-xs text-blue-700">Re-confirm the expiry date below before saving changes.</p>
        </div>
      )}

      {/* Camera mode */}
      {mode === "camera" && !id && (
        <div className="card space-y-3">
          <p className="font-medium text-stone-900">Scan packaging</p>
          {camOn ? (
            <>
              <video ref={vid} autoPlay playsInline className="w-full rounded-lg bg-black aspect-video object-cover" />
              <div className="flex gap-2">
                <button className="btn flex-1" onClick={snap}><Camera size={16} /> Capture</button>
                <button className="btn-ghost" onClick={stopCam}>Cancel</button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button className="btn gap-2" onClick={startCam}><Camera size={16} /> Open camera</button>
              <label className="btn-ghost gap-2 cursor-pointer">
                <Upload size={16} /> Upload photo
                <input type="file" accept="image/*" capture="environment" className="sr-only"
                  onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) send(file); }} />
              </label>
            </div>
          )}
          {busy && (
            <div className="flex items-center gap-2 text-sm text-stone-500">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-forest-600 border-t-transparent" />
              Reading text from image…
            </div>
          )}

          {/* OCR results */}
          {scan && (
            <div className="space-y-3 rounded-xl bg-stone-50 border border-stone-200 p-3">
              <div className="flex items-center justify-between">
                <p className="font-medium text-stone-900">OCR result</p>
                <button className="btn-ghost !min-h-0 !py-1 text-xs gap-1" onClick={() => { setScan(null); setErr(""); }}>
                  <RefreshCw size={12} /> Rescan
                </button>
              </div>

              {scan.ocr_text && (
                <details>
                  <summary className="cursor-pointer text-xs text-stone-500">Raw OCR text</summary>
                  <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-white border p-2 text-xs text-stone-600">{scan.ocr_text}</pre>
                </details>
              )}

              {scan.ambiguous && (
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>{scan.reason || "Multiple dates found — select the EXPIRY date below, or enter it manually."}</span>
                </div>
              )}

              {scan.candidates && scan.candidates.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-stone-700 mb-1.5">
                    Dates found — tap the one that is the <strong>EXPIRY</strong> date:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {scan.candidates.map((c: any, i: number) => (
                      <button
                        key={i}
                        className={`rounded-lg border px-3 py-1.5 text-sm transition ${f.expiry_date === c.value ? "border-forest-500 bg-forest-50 text-forest-800 font-medium" : "border-stone-300 bg-white hover:border-forest-400"}`}
                        onClick={() => { set("expiry_date", c.value); setConfirmed(false); }}>
                        {dmy(c.value)}
                        <span className="ml-1 text-xs text-stone-400">({c.label})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {scan.candidates && scan.candidates.length === 0 && !scan.ambiguous && (
                <p className="text-sm text-stone-500">No dates detected. Enter the expiry date manually below.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Manual entry form */}
      <div className="card space-y-4">
        <p className="font-medium text-stone-900">Product details</p>

        {field("product_name", "Product name")}
        <div>
          <label className="label" htmlFor="category">Category</label>
          <select id="category" className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
          </select>
        </div>
        {field("batch_number", "Batch number (optional)")}

        <div className="grid grid-cols-2 gap-3">
          {field("quantity", "Quantity", "number", { min: 1, step: "1" })}
          {field("purchase_price", "Purchase price (₹ each)", "number", { min: 0, step: "any" })}
        </div>

        <div>
          <label className="label" htmlFor="distributor_id">Distributor</label>
          <select id="distributor_id" className="input" value={f.distributor_id} onChange={(e) => set("distributor_id", e.target.value)}>
            <option value="">None / not set</option>
            {dists.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {!dists.length && (
            <p className="mt-1 text-xs text-stone-400">
              No distributors yet.{" "}
              <Link to="/distributors" className="text-forest-600 underline">Add one</Link> to track return windows.
            </p>
          )}
        </div>

        <div>
          <label className="label" htmlFor="expiry_date">
            Expiry date
            {scan?.suggested_expiry && f.expiry_date !== scan.suggested_expiry && (
              <span className="ml-2 text-xs font-normal text-stone-400">
                (you corrected OCR suggestion {dmy(scan.suggested_expiry)})
              </span>
            )}
          </label>
          <input id="expiry_date" type="date" className={fieldErr.expiry_date ? "input-err" : "input"}
            value={f.expiry_date} onChange={(e) => set("expiry_date", e.target.value)} />
          {fieldErr.expiry_date && <p className="field-err">{fieldErr.expiry_date}</p>}
        </div>

        {/* Confirmation checkbox */}
        <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-stone-200 p-3 hover:bg-stone-50">
          <input type="checkbox" className="mt-0.5 h-5 w-5 rounded accent-forest-700"
            checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span className="text-sm text-stone-700">
            <strong>I confirm</strong> this is the <strong>EXPIRY date</strong> (not manufacturing date) as printed on the package.
          </span>
        </label>

        {confirmed && f.expiry_date && (
          <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-800">
            <CheckCircle size={15} /> Expiry date confirmed: <b>{dmy(f.expiry_date)}</b>
          </div>
        )}

        {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

        <button className="btn w-full" disabled={busy} onClick={save}>
          {busy ? "Saving…" : id ? "Save changes" : "Save batch"}
        </button>
      </div>
    </div>
  );
}
