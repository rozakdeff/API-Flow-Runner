import { useCallback, useEffect, useMemo, useState } from "react";
import Simulator from "./Simulator.jsx";

const initialRegister = {
  nik: "",
  name: "",
  email: "",
  password: "",
  password_confirmation: "",
};

const initialLogin = {
  nik: "",
  password: "",
};

const initialMemberPatch = {
  jenis_kelamin: "",
  nama_pasangan: "",
  alamat: "",
  phone: "",
};

const initialMemberApp = {
  nik: "",
  nama: "",
  jenis_kelamin: "",
  ruang: "",
  tempat_lahir: "",
  tanggal_lahir: "",
  alamat: "",
  alasan: "",
  nama_pasangan: "",
  nik_pasangan: "",
};

const initialResignation = {
  reason: "",
};

const initialSign = {
  id: "",
  role: "pemohon",
  signature_base64: "",
  device: "Web",
  signer_name: "",
};

const initialLoanCreate = {
  alasan: "",
  nominal_pinjaman: "",
  jangka_waktu: "",
  biaya_penundaan_persen: "0.6",
};

const initialPayment = {
  amount: "",
  paid_at: "",
  method: "transfer",
  note: "",
  proof: null,
};

const initialSavingsHistory = {
  month: "",
  year: "",
};


const formatJson = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

export default function App() {
  const [page, setPage] = useState(
    () => (window.location.hash === "#/simulator" ? "simulator" : "testbench")
  );
  const [baseUrl, setBaseUrl] = useState("https://ksp-koskera.test/api");
  const [token, setToken] = useState(
    () => localStorage.getItem("ksp_token") || ""
  );
  const [lastResponse, setLastResponse] = useState(null);
  const [download, setDownload] = useState(null);

  const [authNik, setAuthNik] = useState("");
  const [register, setRegister] = useState(initialRegister);
  const [login, setLogin] = useState(initialLogin);

  const [memberPatch, setMemberPatch] = useState(initialMemberPatch);
  const [memberApp, setMemberApp] = useState(initialMemberApp);
  const [resignation, setResignation] = useState(initialResignation);

  const [submissionId, setSubmissionId] = useState("");
  const [sign, setSign] = useState(initialSign);
  const [documentId, setDocumentId] = useState("");

  const [loanCreate, setLoanCreate] = useState(initialLoanCreate);
  const [loanId, setLoanId] = useState("");
  const [loanInstallmentsId, setLoanInstallmentsId] = useState("");

  const [installmentId, setInstallmentId] = useState("");
  const [payment, setPayment] = useState(initialPayment);
  const [savingsHistory, setSavingsHistory] = useState(initialSavingsHistory);


  const apiBase = useMemo(() => baseUrl.replace(/\/$/, ""), [baseUrl]);

  useEffect(() => {
    const handleHashChange = () => {
      setPage(window.location.hash === "#/simulator" ? "simulator" : "testbench");
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const updateToken = (value) => {
    setToken(value);
    if (value) {
      localStorage.setItem("ksp_token", value);
    } else {
      localStorage.removeItem("ksp_token");
    }
  };

  const request = useCallback(
    async (
      path,
      { method = "GET", body, isFormData = false, responseType = "json" } = {}
    ) => {
    const url = `${apiBase}${path}`;
    const headers = {
      Accept: "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    let payload = undefined;
    if (body !== undefined && body !== null) {
      if (isFormData) {
        payload = body;
      } else {
        headers["Content-Type"] = "application/json";
        payload = JSON.stringify(body);
      }
    }

    const started = performance.now();
    setDownload(null);
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: payload,
      });
      const duration = Math.round(performance.now() - started);
      let data = null;

      if (responseType === "blob") {
        data = await response.blob();
      } else {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          data = await response.json();
        } else {
          data = await response.text();
        }
      }

      const result = {
        ok: response.ok,
        status: response.status,
        method,
        url,
        duration,
        data,
      };
      setLastResponse(result);
      return result;
    } catch (error) {
      const duration = Math.round(performance.now() - started);
      const result = {
        ok: false,
        status: 0,
        method,
        url,
        duration,
        data: null,
        error: error?.message || "Network error",
      };
      setLastResponse(result);
      return result;
    }
    },
    [apiBase, token]
  );

  const handleLogin = async () => {
    const result = await request("/auth/login", {
      method: "POST",
      body: login,
    });
    if (result?.data?.token) {
      updateToken(result.data.token);
    }
  };

  const handleRegister = async () => {
    const result = await request("/auth/register", {
      method: "POST",
      body: register,
    });
    if (result?.data?.token) {
      updateToken(result.data.token);
    }
  };

  const handleLogout = async () => {
    await request("/auth/logout", { method: "POST" });
    updateToken("");
  };

  const handleSignatureFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSign((prev) => ({ ...prev, signature_base64: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadDocument = async () => {
    const result = await request(`/submissions/${documentId}/document`, {
      method: "GET",
      responseType: "blob",
    });
    if (result.ok) {
      const blobUrl = URL.createObjectURL(result.data);
      setDownload({
        url: blobUrl,
        name: `submission-${documentId}.pdf`,
      });
    }
  };

  const handlePaymentSubmit = async () => {
    const formData = new FormData();
    if (payment.amount) formData.append("amount", payment.amount);
    if (payment.paid_at) formData.append("paid_at", payment.paid_at);
    if (payment.method) formData.append("method", payment.method);
    if (payment.note) formData.append("note", payment.note);
    if (payment.proof) formData.append("proof", payment.proof);

    await request(`/installments/${installmentId}/payments`, {
      method: "POST",
      body: formData,
      isFormData: true,
    });
  };

  const tokenFromResponse =
    lastResponse?.data?.token || lastResponse?.data?.access_token;

  return (
    <div className="app">
      <div className="page-toggle">
        <a
          className={page === "testbench" ? "active" : ""}
          href="#/"
        >
          Testbench
        </a>
        <a
          className={page === "simulator" ? "active" : ""}
          href="#/simulator"
        >
          Simulator
        </a>
      </div>
      {page === "simulator" ? (
        <Simulator
          baseUrl={baseUrl}
          setBaseUrl={setBaseUrl}
          token={token}
          updateToken={updateToken}
          request={request}
          lastResponse={lastResponse}
          setLastResponse={setLastResponse}
        />
      ) : null}
      {page !== "simulator" ? (
      <>
      <header className="hero">
        <div>
          <p className="eyebrow">KSP Koskera API Testbench</p>
          <h1>Frontend ringkas untuk ngetes flow backend</h1>
          <p className="lead">
            Fokus ke flow auth, onboarding, submission, loan, installment, dan
            savings. Semua request di sini pakai base URL dan token yang kamu
            atur sendiri.
          </p>
        </div>
        <div className="hero-card">
          <div className="field">
            <label>Base URL</label>
            <input
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="https://ksp-koskera.test/api"
            />
          </div>
          <div className="field">
            <label>Token</label>
            <textarea
              rows={3}
              value={token}
              onChange={(event) => updateToken(event.target.value)}
              placeholder="Bearer token"
            />
          </div>
          <div className="row">
            <button
              className="ghost"
              type="button"
              onClick={() => updateToken("")}
            >
              Clear Token
            </button>
            {tokenFromResponse ? (
              <button
                type="button"
                onClick={() => updateToken(tokenFromResponse)}
              >
                Pakai Token Dari Response
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="layout">
        <main className="grid">
          <section className="card">
            <h2>Auth</h2>
            <div className="field">
              <label>Check NIK</label>
              <div className="row">
                <input
                  value={authNik}
                  onChange={(event) => setAuthNik(event.target.value)}
                  placeholder="3374xxxxxxxxxxxx"
                />
                <button
                  type="button"
                  onClick={() =>
                    request("/auth/check-nik", {
                      method: "POST",
                      body: { nik: authNik },
                    })
                  }
                >
                  POST /auth/check-nik
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Register</label>
              <input
                value={register.nik}
                onChange={(event) =>
                  setRegister((prev) => ({ ...prev, nik: event.target.value }))
                }
                placeholder="NIK"
              />
              <input
                value={register.name}
                onChange={(event) =>
                  setRegister((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="Nama"
              />
              <input
                value={register.email}
                onChange={(event) =>
                  setRegister((prev) => ({ ...prev, email: event.target.value }))
                }
                placeholder="Email"
                type="email"
              />
              <input
                value={register.password}
                onChange={(event) =>
                  setRegister((prev) => ({
                    ...prev,
                    password: event.target.value,
                  }))
                }
                placeholder="Password"
                type="password"
              />
              <input
                value={register.password_confirmation}
                onChange={(event) =>
                  setRegister((prev) => ({
                    ...prev,
                    password_confirmation: event.target.value,
                  }))
                }
                placeholder="Konfirmasi Password"
                type="password"
              />
              <div className="row">
                <button type="button" onClick={handleRegister}>
                  POST /auth/register
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => setRegister(initialRegister)}
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Login</label>
              <input
                value={login.nik}
                onChange={(event) =>
                  setLogin((prev) => ({ ...prev, nik: event.target.value }))
                }
                placeholder="NIK"
              />
              <input
                value={login.password}
                onChange={(event) =>
                  setLogin((prev) => ({
                    ...prev,
                    password: event.target.value,
                  }))
                }
                placeholder="Password"
                type="password"
              />
              <div className="row">
                <button type="button" onClick={handleLogin}>
                  POST /auth/login
                </button>
                <button className="ghost" type="button" onClick={handleLogout}>
                  POST /auth/logout
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => request("/auth/me")}
                >
                  GET /auth/me
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Onboarding</h2>
            <p className="hint">
              Cek langkah onboarding terbaru untuk user aktif.
            </p>
            <button type="button" onClick={() => request("/onboarding")}>
              GET /onboarding
            </button>
          </section>

          <section className="card">
            <h2>Member</h2>
            <div className="field">
              <label>Update Profil (PATCH /member/me)</label>
              <input
                value={memberPatch.jenis_kelamin}
                onChange={(event) =>
                  setMemberPatch((prev) => ({
                    ...prev,
                    jenis_kelamin: event.target.value,
                  }))
                }
                placeholder="Jenis kelamin (L/P)"
              />
              <input
                value={memberPatch.nama_pasangan}
                onChange={(event) =>
                  setMemberPatch((prev) => ({
                    ...prev,
                    nama_pasangan: event.target.value,
                  }))
                }
                placeholder="Nama pasangan"
              />
              <input
                value={memberPatch.alamat}
                onChange={(event) =>
                  setMemberPatch((prev) => ({
                    ...prev,
                    alamat: event.target.value,
                  }))
                }
                placeholder="Alamat"
              />
              <input
                value={memberPatch.phone}
                onChange={(event) =>
                  setMemberPatch((prev) => ({
                    ...prev,
                    phone: event.target.value,
                  }))
                }
                placeholder="Phone"
              />
              <div className="row">
                <button
                  type="button"
                  onClick={() =>
                    request("/member/me", {
                      method: "PATCH",
                      body: memberPatch,
                    })
                  }
                >
                  PATCH /member/me
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => setMemberPatch(initialMemberPatch)}
                >
                  Reset
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Member Application</h2>
            <div className="field">
              <label>Pengajuan Anggota Baru</label>
              <input
                value={memberApp.nik}
                onChange={(event) =>
                  setMemberApp((prev) => ({ ...prev, nik: event.target.value }))
                }
                placeholder="NIK"
              />
              <input
                value={memberApp.nama}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    nama: event.target.value,
                  }))
                }
                placeholder="Nama"
              />
              <input
                value={memberApp.jenis_kelamin}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    jenis_kelamin: event.target.value,
                  }))
                }
                placeholder="Jenis kelamin (L/P)"
              />
              <input
                value={memberApp.ruang}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    ruang: event.target.value,
                  }))
                }
                placeholder="Ruang"
              />
              <input
                value={memberApp.tempat_lahir}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    tempat_lahir: event.target.value,
                  }))
                }
                placeholder="Tempat lahir"
              />
              <input
                value={memberApp.tanggal_lahir}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    tanggal_lahir: event.target.value,
                  }))
                }
                placeholder="Tanggal lahir"
                type="date"
              />
              <input
                value={memberApp.alamat}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    alamat: event.target.value,
                  }))
                }
                placeholder="Alamat"
              />
              <textarea
                rows={3}
                value={memberApp.alasan}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    alasan: event.target.value,
                  }))
                }
                placeholder="Alasan"
              />
              <input
                value={memberApp.nama_pasangan}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    nama_pasangan: event.target.value,
                  }))
                }
                placeholder="Nama pasangan"
              />
              <input
                value={memberApp.nik_pasangan}
                onChange={(event) =>
                  setMemberApp((prev) => ({
                    ...prev,
                    nik_pasangan: event.target.value,
                  }))
                }
                placeholder="NIK pasangan"
              />
              <div className="row">
                <button
                  type="button"
                  onClick={() =>
                    request("/member-applications", {
                      method: "POST",
                      body: memberApp,
                    })
                  }
                >
                  POST /member-applications
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => request("/member-applications/me")}
                >
                  GET /member-applications/me
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() =>
                    request("/submissions/member-applications/me/latest")
                  }
                >
                  GET /submissions/member-applications/me/latest
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Member Resignation</h2>
            <div className="field">
              <label>Pengunduran Diri</label>
              <textarea
                rows={3}
                value={resignation.reason}
                onChange={(event) =>
                  setResignation((prev) => ({
                    ...prev,
                    reason: event.target.value,
                  }))
                }
                placeholder="Alasan pengunduran diri"
              />
              <div className="row">
                <button
                  type="button"
                  onClick={() =>
                    request("/member-resignations", {
                      method: "POST",
                      body: resignation,
                    })
                  }
                >
                  POST /member-resignations
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => request("/member-resignations/me")}
                >
                  GET /member-resignations/me
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Submission</h2>
            <div className="field">
              <label>Get Submission</label>
              <div className="row">
                <input
                  value={submissionId}
                  onChange={(event) => setSubmissionId(event.target.value)}
                  placeholder="Submission ID"
                />
                <button
                  type="button"
                  onClick={() =>
                    request(`/submissions/${submissionId}`, {
                      method: "GET",
                    })
                  }
                >
                  GET /submissions/{`{id}`}
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Sign Submission</label>
              <input
                value={sign.id}
                onChange={(event) =>
                  setSign((prev) => ({ ...prev, id: event.target.value }))
                }
                placeholder="Submission ID"
              />
              <select
                value={sign.role}
                onChange={(event) =>
                  setSign((prev) => ({ ...prev, role: event.target.value }))
                }
              >
                <option value="pemohon">pemohon</option>
                <option value="suami_istri">suami_istri</option>
              </select>
              <textarea
                rows={3}
                value={sign.signature_base64}
                onChange={(event) =>
                  setSign((prev) => ({
                    ...prev,
                    signature_base64: event.target.value,
                  }))
                }
                placeholder="signature_base64 (data:image/png;base64,...)"
              />
              <input
                value={sign.signer_name}
                onChange={(event) =>
                  setSign((prev) => ({
                    ...prev,
                    signer_name: event.target.value,
                  }))
                }
                placeholder="Nama penanda tangan"
              />
              <input
                value={sign.device}
                onChange={(event) =>
                  setSign((prev) => ({ ...prev, device: event.target.value }))
                }
                placeholder="Device info"
              />
              <div className="row">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) =>
                    handleSignatureFile(event.target.files?.[0])
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    request(`/submissions/${sign.id}/sign`, {
                      method: "POST",
                      body: {
                        role: sign.role,
                        signature_base64: sign.signature_base64,
                        signer_name: sign.signer_name || undefined,
                        device_info: { device: sign.device },
                      },
                    })
                  }
                >
                  POST /submissions/{`{id}`}/sign
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Download Dokumen (PDF)</label>
              <div className="row">
                <input
                  value={documentId}
                  onChange={(event) => setDocumentId(event.target.value)}
                  placeholder="Submission ID"
                />
                <button type="button" onClick={handleDownloadDocument}>
                  GET /submissions/{`{id}`}/document
                </button>
              </div>
              {download ? (
                <a className="download" href={download.url} download={download.name}>
                  Download {download.name}
                </a>
              ) : null}
            </div>
          </section>

          <section className="card">
            <h2>Loans</h2>
            <div className="field">
              <label>Ajukan Pinjaman</label>
              <textarea
                rows={2}
                value={loanCreate.alasan}
                onChange={(event) =>
                  setLoanCreate((prev) => ({
                    ...prev,
                    alasan: event.target.value,
                  }))
                }
                placeholder="Alasan"
              />
              <input
                value={loanCreate.nominal_pinjaman}
                onChange={(event) =>
                  setLoanCreate((prev) => ({
                    ...prev,
                    nominal_pinjaman: event.target.value,
                  }))
                }
                placeholder="Nominal pinjaman"
                type="number"
              />
              <input
                value={loanCreate.jangka_waktu}
                onChange={(event) =>
                  setLoanCreate((prev) => ({
                    ...prev,
                    jangka_waktu: event.target.value,
                  }))
                }
                placeholder="Jangka waktu (bulan)"
                type="number"
              />
              <input
                value={loanCreate.biaya_penundaan_persen}
                onChange={(event) =>
                  setLoanCreate((prev) => ({
                    ...prev,
                    biaya_penundaan_persen: event.target.value,
                  }))
                }
                placeholder="Biaya penundaan persen"
                type="number"
              />
              <div className="row">
                <button
                  type="button"
                  onClick={() =>
                    request("/loans", { method: "POST", body: loanCreate })
                  }
                >
                  POST /loans
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => request("/loans/me")}
                >
                  GET /loans/me
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => request("/loans/me/latest")}
                >
                  GET /loans/me/latest
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Loan by ID</label>
              <div className="row">
                <input
                  value={loanId}
                  onChange={(event) => setLoanId(event.target.value)}
                  placeholder="Loan ID"
                />
                <button type="button" onClick={() => request(`/loans/${loanId}`)}>
                  GET /loans/{`{id}`}
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() =>
                    request(`/loans/${loanId}/cancel`, { method: "PATCH" })
                  }
                >
                  PATCH /loans/{`{id}`}/cancel
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Installments by Loan ID</label>
              <div className="row">
                <input
                  value={loanInstallmentsId}
                  onChange={(event) => setLoanInstallmentsId(event.target.value)}
                  placeholder="Loan ID"
                />
                <button
                  type="button"
                  onClick={() =>
                    request(`/loans/${loanInstallmentsId}/installments`)
                  }
                >
                  GET /loans/{`{id}`}/installments
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Installments</h2>
            <div className="field">
              <label>Detail Installment</label>
              <div className="row">
                <input
                  value={installmentId}
                  onChange={(event) => setInstallmentId(event.target.value)}
                  placeholder="Installment ID"
                />
                <button
                  type="button"
                  onClick={() => request(`/installments/${installmentId}`)}
                >
                  GET /installments/{`{id}`}
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="field">
              <label>Upload Pembayaran</label>
              <input
                value={payment.amount}
                onChange={(event) =>
                  setPayment((prev) => ({
                    ...prev,
                    amount: event.target.value,
                  }))
                }
                placeholder="Amount"
                type="number"
              />
              <input
                value={payment.paid_at}
                onChange={(event) =>
                  setPayment((prev) => ({
                    ...prev,
                    paid_at: event.target.value,
                  }))
                }
                type="datetime-local"
              />
              <select
                value={payment.method}
                onChange={(event) =>
                  setPayment((prev) => ({
                    ...prev,
                    method: event.target.value,
                  }))
                }
              >
                <option value="transfer">transfer</option>
                <option value="potong_gaji">potong_gaji</option>
                <option value="cash">cash</option>
              </select>
              <input
                value={payment.note}
                onChange={(event) =>
                  setPayment((prev) => ({ ...prev, note: event.target.value }))
                }
                placeholder="Note"
              />
              <input
                type="file"
                onChange={(event) =>
                  setPayment((prev) => ({
                    ...prev,
                    proof: event.target.files?.[0] || null,
                  }))
                }
              />
              <div className="row">
                <button type="button" onClick={handlePaymentSubmit}>
                  POST /installments/{`{id}`}/payments
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => setPayment(initialPayment)}
                >
                  Reset
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Savings</h2>
            <div className="row">
              <button type="button" onClick={() => request("/savings/summary")}>
                GET /savings/summary
              </button>
              <button
                className="ghost"
                type="button"
                onClick={() =>
                  request(
                    `/savings/history?month=${savingsHistory.month}&year=${savingsHistory.year}`
                  )
                }
              >
                GET /savings/history
              </button>
            </div>
            <div className="field">
              <label>History Filter</label>
              <div className="row">
                <input
                  value={savingsHistory.month}
                  onChange={(event) =>
                    setSavingsHistory((prev) => ({
                      ...prev,
                      month: event.target.value,
                    }))
                  }
                  placeholder="Month"
                  type="number"
                />
                <input
                  value={savingsHistory.year}
                  onChange={(event) =>
                    setSavingsHistory((prev) => ({
                      ...prev,
                      year: event.target.value,
                    }))
                  }
                  placeholder="Year"
                  type="number"
                />
              </div>
            </div>
          </section>

        </main>

        <aside className="response">
          <div className="response-header">
            <h3>Response Terakhir</h3>
            {lastResponse ? (
              <span className={`pill ${lastResponse.ok ? "ok" : "error"}`}>
                {`${lastResponse.status || "ERR"}`}
              </span>
            ) : null}
          </div>
          {lastResponse ? (
            <>
              <p className="meta">
                {lastResponse.method} {lastResponse.url}
              </p>
              <p className="meta">Durasi: {lastResponse.duration} ms</p>
              {lastResponse.error ? (
                <p className="error">{lastResponse.error}</p>
              ) : null}
              <pre>{formatJson(lastResponse.data)}</pre>
            </>
          ) : (
            <p className="hint">Jalankan request pertama untuk melihat hasil.</p>
          )}
        </aside>
      </div>
      </>
      ) : null}
    </div>
  );
}
