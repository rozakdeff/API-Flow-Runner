import { useEffect, useMemo, useRef, useState } from "react";

const STEP_TO_VIEW = {
  apply_member: "apply_member",
  sign_member_application: "sign_member_application",
  sign_resignation: "sign_resignation",
  create_loan: "create_loan",
  sign_loan: "sign_loan",
  home_member: "home",
};

const now = new Date();
const defaultMonth = String(now.getMonth() + 1);
const defaultYear = String(now.getFullYear());

export default function Simulator({
  baseUrl,
  setBaseUrl,
  token,
  updateToken,
  request,
  lastResponse,
}) {
  const [activeTab, setActiveTab] = useState("home");
  const [authNik, setAuthNik] = useState("");
  const [login, setLogin] = useState({ nik: "", password: "" });
  const [register, setRegister] = useState({
    nik: "",
    name: "",
    email: "",
    password: "",
    password_confirmation: "",
  });
  const [memberPatch, setMemberPatch] = useState({
    jenis_kelamin: "",
    nama_pasangan: "",
    alamat: "",
    phone: "",
  });
  const [memberMe, setMemberMe] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [memberApp, setMemberApp] = useState({
    nik: "",
    nama: "",
    jenis_kelamin: "",
    room_id: "",
    tempat_lahir: "",
    tanggal_lahir: "",
    alamat: "",
    alasan: "",
    nama_pasangan: "",
    nik_pasangan: "",
  });
  const [resignation, setResignation] = useState({ reason: "" });
  const [sign, setSign] = useState({
    id: "",
    role: "pemohon",
    signature_base64: "",
    device: "Web",
    signer_name: "",
  });
  const [loanCreate, setLoanCreate] = useState({
    alasan: "",
    nominal_pinjaman: "",
    jangka_waktu: "",
    biaya_penundaan_persen: "0.6",
  });
  const [latestLoanSubmission, setLatestLoanSubmission] = useState(null);
  const [payment, setPayment] = useState({
    amount: "",
    paid_at: "",
    method: "transfer",
    note: "",
    proof: null,
  });
  const [download, setDownload] = useState(null);
  const [profile, setProfile] = useState(null);
  const [onboarding, setOnboarding] = useState(null);
  const [memberLatest, setMemberLatest] = useState(null);
  const [resignationLatest, setResignationLatest] = useState(null);
  const [latestMemberSubmission, setLatestMemberSubmission] = useState(null);
  const [latestLoan, setLatestLoan] = useState(null);
  const [loans, setLoans] = useState([]);
  const [selectedLoan, setSelectedLoan] = useState(null);
  const [installments, setInstallments] = useState([]);
  const [upcomingInstallment, setUpcomingInstallment] = useState(null);
  const [selectedInstallment, setSelectedInstallment] = useState(null);
  const [savingsSummary, setSavingsSummary] = useState(null);
  const [savingsHistory, setSavingsHistory] = useState(null);
  const [savingsFilter, setSavingsFilter] = useState({
    month: defaultMonth,
    year: defaultYear,
  });
  const [loading, setLoading] = useState({});

  const isAuthed = Boolean(token);
  const tokenFromResponse =
    lastResponse?.data?.token || lastResponse?.data?.access_token;
  const lastAutoToken = useRef(null);

  const setBusy = (key, value) =>
    setLoading((prev) => ({ ...prev, [key]: value }));

  const loadProfile = async () => {
    setBusy("profile", true);
    const res = await request("/auth/me");
    setProfile(res?.data || null);
    setBusy("profile", false);
    return res?.data;
  };

  const loadOnboarding = async () => {
    setBusy("onboarding", true);
    const res = await request("/onboarding");
    setOnboarding(res?.data || null);
    setBusy("onboarding", false);
    return res?.data;
  };

  const loadMemberMe = async () => {
    setBusy("memberMe", true);
    const res = await request("/member/me");
    setMemberMe(res?.data || null);
    const m = res?.data?.member || {};
    const u = res?.data?.user || {};
    setMemberPatch((prev) => ({
      jenis_kelamin: prev.jenis_kelamin || m.jenis_kelamin || "",
      nama_pasangan: prev.nama_pasangan || m.nama_pasangan || "",
      alamat: prev.alamat || m.alamat || "",
      phone: prev.phone || u.phone || "",
    }));
    setBusy("memberMe", false);
    return res?.data;
  };

  const loadRooms = async () => {
    setBusy("rooms", true);
    const res = await request("/rooms");
    setRooms(res?.data?.data || []);
    setBusy("rooms", false);
    return res?.data?.data || [];
  };

  const loadMemberLatest = async () => {
    setBusy("memberLatest", true);
    const res = await request("/member-applications/me");
    setMemberLatest(res?.data || null);
    setBusy("memberLatest", false);
    return res?.data;
  };

  const loadResignationLatest = async ({ setSignId = false } = {}) => {
    setBusy("resignationLatest", true);
    const res = await request("/member-resignations/me");
    setResignationLatest(res?.data || null);
    if (setSignId && res?.data?.submission?.id) {
      setSign((prev) => ({ ...prev, id: String(res.data.submission.id) }));
    }
    setBusy("resignationLatest", false);
    return res?.data;
  };

  const loadLatestMemberSubmission = async () => {
    setBusy("latestMemberSubmission", true);
    const res = await request("/submissions/member-applications/me/latest");
    setLatestMemberSubmission(res?.data || null);
    if (res?.data?.submission?.id) {
      setSign((prev) => ({ ...prev, id: String(res.data.submission.id) }));
      setDownload(null);
    }
    setBusy("latestMemberSubmission", false);
    return res?.data;
  };

  const loadLatestLoan = async () => {
    setBusy("latestLoan", true);
    const res = await request("/loans/me/latest");
    setLatestLoan(res?.data || null);
    setBusy("latestLoan", false);
    return res?.data;
  };

  const loadLoans = async () => {
    setBusy("loans", true);
    const res = await request("/loans/me");
    setLoans(res?.data?.data || []);
    setBusy("loans", false);
    return res?.data?.data || [];
  };

  const loadLoanInstallments = async (loanId, { forHome = false } = {}) => {
    if (!loanId) return null;
    setBusy("installments", true);
    const res = await request(`/loans/${loanId}/installments`);
    setSelectedLoan((prev) => {
      const next = res?.data?.loan || null;
      if (!next) return null;
      return { ...(prev || {}), ...next };
    });
    setInstallments(res?.data?.installments || []);
    if (forHome) {
      const list = res?.data?.installments || [];
      const upcoming = [...list].sort((a, b) => {
        const aDate = new Date(a.due_date || a.due_at || a.due || 0).getTime();
        const bDate = new Date(b.due_date || b.due_at || b.due || 0).getTime();
        return aDate - bDate;
      })[0];
      setUpcomingInstallment(upcoming || null);
    }
    setBusy("installments", false);
    return res?.data;
  };

  const loadSavingsSummary = async () => {
    setBusy("savingsSummary", true);
    const yearQ = savingsFilter.year ? `?year=${encodeURIComponent(savingsFilter.year)}` : "";
    const res = await request(`/savings/summary${yearQ}`);
    setSavingsSummary(res?.data || null);
    setBusy("savingsSummary", false);
    return res?.data;
  };

  const loadSavingsHistory = async () => {
    setBusy("savingsHistory", true);
    const res = await request(
      `/savings/history?month=${savingsFilter.month}&year=${savingsFilter.year}`
    );
    setSavingsHistory(res?.data || null);
    setBusy("savingsHistory", false);
    return res?.data;
  };

  useEffect(() => {
    if (!isAuthed) {
      lastAutoToken.current = null;
      setActiveTab("auth");
      return;
    }
    if (lastAutoToken.current === token) return;
    lastAutoToken.current = token;
    (async () => {
      const me = await loadProfile();
      const step = me?.next_step;
      if (step && STEP_TO_VIEW[step]) {
        setActiveTab(STEP_TO_VIEW[step]);
      } else {
        const ob = await loadOnboarding();
        if (ob?.next_step && STEP_TO_VIEW[ob.next_step]) {
          setActiveTab(STEP_TO_VIEW[ob.next_step]);
        } else {
          setActiveTab("home");
        }
      }
      await Promise.all([loadLatestLoan(), loadMemberLatest(), loadResignationLatest()]);
    })();
  }, [isAuthed, token]);

  useEffect(() => {
    if (!isAuthed) return;
    if (activeTab === "home") {
      loadLatestLoan().then((data) => {
        if (data?.loan?.id) {
          loadLoanInstallments(data.loan.id, { forHome: true });
        }
      });
      loadSavingsSummary();
    }
    if (activeTab === "apply_member") {
      if (rooms.length === 0) loadRooms();
    }
    if (activeTab === "loans") {
      loadLoans();
    }
    if (activeTab === "installments" && latestLoan?.loan?.id) {
      loadLoanInstallments(latestLoan.loan.id);
    }
    if (activeTab === "sign_member_application") {
      loadLatestMemberSubmission();
    }
    if (activeTab === "sign_resignation") {
      loadResignationLatest({ setSignId: true });
    }
    if (activeTab === "sign_loan") {
      loadLatestLoan().then((data) => {
        if (data?.submission?.id) {
          setSign((prev) => ({ ...prev, id: String(data.submission.id) }));
        }
      });
    }
    if (activeTab === "savings") {
      loadSavingsSummary();
      loadSavingsHistory();
    }
    if (activeTab === "profile") {
      loadMemberMe();
    }
  }, [activeTab, isAuthed]);

  useEffect(() => {
    if (!profile) return;
    setMemberPatch((prev) => ({
      jenis_kelamin:
        prev.jenis_kelamin ||
        profile?.member?.jenis_kelamin ||
        profile?.member?.gender ||
        "",
      nama_pasangan:
        prev.nama_pasangan || profile?.member?.nama_pasangan || "",
      alamat: prev.alamat || profile?.member?.alamat || "",
      phone: prev.phone || profile?.user?.phone || "",
    }));
  }, [profile]);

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

  const handleDownloadDocument = async (submissionId) => {
    if (!submissionId) return;
    const result = await request(`/submissions/${submissionId}/document`, {
      method: "GET",
      responseType: "blob",
    });
    if (result.ok) {
      const blobUrl = URL.createObjectURL(result.data);
      setDownload({ url: blobUrl, name: `submission-${submissionId}.pdf` });
    }
  };

  const handlePaymentSubmit = async () => {
    if (!selectedInstallment?.id) return;
    const formData = new FormData();
    if (payment.amount) formData.append("amount", payment.amount);
    if (payment.paid_at) formData.append("paid_at", payment.paid_at);
    if (payment.method) formData.append("method", payment.method);
    if (payment.note) formData.append("note", payment.note);
    if (payment.proof) formData.append("proof", payment.proof);

    await request(`/installments/${selectedInstallment.id}/payments`, {
      method: "POST",
      body: formData,
      isFormData: true,
    });
  };

  const isMemberActive = profile?.member?.status === "active";

  const navItems = useMemo(() => {
    if (!isAuthed) return ["auth"];
    const items = ["home", "loans", "installments", "savings", "profile"];
    if (!isMemberActive) items.unshift("apply_member");
    items.splice(
      2,
      0,
      "sign_member_application",
      "create_loan",
      "sign_loan",
      "sign_resignation"
    );
    items.push("resignation");
    return items;
  }, [isAuthed, isMemberActive]);

  return (
    <div className="sim-page">
      <header className="sim-hero">
        <div>
          <p className="eyebrow">KSP Koskera App Simulator</p>
          <h1>Simulasi Aplikasi Real</h1>
          <p className="lead">
            Login/register dulu, lalu fitur terbuka sesuai status user. Flow
            otomatis mengikuti `next_step`.
          </p>
        </div>
        <div className="sim-config">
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
            <button className="ghost" type="button" onClick={() => updateToken("")}
            >
              Clear Token
            </button>
            {tokenFromResponse ? (
              <button type="button" onClick={() => updateToken(tokenFromResponse)}>
                Pakai Token Dari Response
              </button>
            ) : null}
            {isAuthed ? (
              <button className="ghost" type="button" onClick={handleLogout}>
                Logout
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="sim-layout">
        <aside className="sim-sidebar">
          <h3>Navigation</h3>
          <div className="sim-nav">
            {navItems.map((item) => (
              <button
                key={item}
                type="button"
                className={activeTab === item ? "active" : ""}
                onClick={() => setActiveTab(item)}
              >
                {item.replace(/_/g, " ")}
              </button>
            ))}
          </div>
          <div className="sim-actions">
            <button className="ghost" type="button" onClick={loadProfile}>
              Refresh Profile
            </button>
            <button className="ghost" type="button" onClick={loadOnboarding}>
              Check Onboarding
            </button>
          </div>
        </aside>

        <main className="sim-main">
          {!isAuthed && activeTab === "auth" ? (
            <section className="card">
              <h2>Login & Register</h2>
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
                    Check NIK
                  </button>
                </div>
              </div>
              <div className="divider" />
              <div className="grid">
                <div className="card">
                  <h3>Register</h3>
                  <div className="field">
                    <input
                      value={register.nik}
                      onChange={(event) =>
                        setRegister((prev) => ({
                          ...prev,
                          nik: event.target.value,
                        }))
                      }
                      placeholder="NIK"
                    />
                    <input
                      value={register.name}
                      onChange={(event) =>
                        setRegister((prev) => ({
                          ...prev,
                          name: event.target.value,
                        }))
                      }
                      placeholder="Nama"
                    />
                    <input
                      value={register.email}
                      onChange={(event) =>
                        setRegister((prev) => ({
                          ...prev,
                          email: event.target.value,
                        }))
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
                    <button type="button" onClick={handleRegister}>
                      Daftar
                    </button>
                  </div>
                </div>
                <div className="card">
                  <h3>Login</h3>
                  <div className="field">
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
                    <button type="button" onClick={handleLogin}>
                      Login
                    </button>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {isAuthed && activeTab === "home" ? (
            <>
              <section className="card">
                <h2>Home</h2>
                <div className="grid">
                  <div className="card">
                    <h3>Pinjaman Berjalan</h3>
                    <p className="hint">
                      {latestLoan?.loan
                        ? `Loan #${latestLoan.loan.id} · ${latestLoan.loan.status}`
                        : "Belum ada pinjaman"}
                    </p>
                    <button type="button" onClick={loadLatestLoan}>
                      Refresh
                    </button>
                  </div>
                  <div className="card">
                    <h3>Saving</h3>
                    <p className="hint">
                      Total: {savingsSummary?.total ?? "-"}
                    </p>
                    <button type="button" onClick={loadSavingsSummary}>
                      Refresh
                    </button>
                  </div>
                  <div className="card">
                    <h3>Cicilan Terdekat</h3>
                    <p className="hint">
                      {upcomingInstallment
                        ? `#${upcomingInstallment.installment_no || upcomingInstallment.id} · ${upcomingInstallment.status}`
                        : "Belum ada cicilan"}
                    </p>
                    <p className="meta">
                      Due:{" "}
                      {upcomingInstallment?.due_date ||
                        upcomingInstallment?.due_at ||
                        upcomingInstallment?.due ||
                        "-"}
                    </p>
                  </div>
                </div>
              </section>
              <section className="card">
                <h2>Status Member</h2>
                <p className="hint">{profile?.member?.status_label || "-"}</p>
                <p className="meta">Next step: {profile?.next_step || "-"}</p>
              </section>
            </>
          ) : null}

          {isAuthed && activeTab === "apply_member" && !isMemberActive ? (
            <section className="card">
              <h2>Pengajuan Anggota</h2>
              <div className="field">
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
                    setMemberApp((prev) => ({ ...prev, nama: event.target.value }))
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
                {rooms.length ? (
                  <select
                    value={memberApp.room_id}
                    onChange={(event) =>
                      setMemberApp((prev) => ({
                        ...prev,
                        room_id: event.target.value,
                      }))
                    }
                  >
                    <option value="">Pilih Ruang</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={memberApp.room_id}
                    onChange={(event) =>
                      setMemberApp((prev) => ({
                        ...prev,
                        room_id: event.target.value,
                      }))
                    }
                    placeholder="Room ID"
                    type="number"
                  />
                )}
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
                <button
                  type="button"
                  onClick={async () => {
                    const res = await request("/member-applications", {
                      method: "POST",
                      body: {
                        ...memberApp,
                        room_id: memberApp.room_id ? Number(memberApp.room_id) : undefined,
                      },
                    });
                    if (res?.data?.submission_id) {
                      setSign((prev) => ({
                        ...prev,
                        id: String(res.data.submission_id),
                      }));
                      setActiveTab("sign_member_application");
                    }
                  }}
                >
                  Kirim Pengajuan
                </button>
              </div>
            </section>
          ) : null}

          {isAuthed && activeTab === "sign_member_application" ? (
            <section className="card">
              <h2>Tanda Tangan Pengajuan</h2>
              <div className="row">
                <button className="ghost" type="button" onClick={loadLatestMemberSubmission}>
                  Ambil Submission Terbaru
                </button>
              </div>
              <div className="field">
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
                  placeholder="signature_base64"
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
                    Sign Submission
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          {isAuthed && activeTab === "sign_resignation" ? (
            <section className="card">
              <h2>Tanda Tangan Resignation</h2>
              <div className="row">
                <button
                  className="ghost"
                  type="button"
                  onClick={() => loadResignationLatest({ setSignId: true })}
                >
                  Ambil Submission Resign Terbaru
                </button>
                {sign.id ? (
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => handleDownloadDocument(sign.id)}
                  >
                    Download Dokumen
                  </button>
                ) : null}
              </div>
              <div className="field">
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
                  placeholder="signature_base64"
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
                    Sign Submission
                  </button>
                </div>
              </div>
              {download ? (
                <a className="download" href={download.url} download={download.name}>
                  Download {download.name}
                </a>
              ) : null}
            </section>
          ) : null}

          {isAuthed && activeTab === "create_loan" ? (
            <section className="card">
              <h2>Pengajuan Pinjaman</h2>
              <div className="field">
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
                  placeholder="Jangka waktu"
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
                <button
                  type="button"
                  onClick={async () => {
                    const res = await request("/loans", {
                      method: "POST",
                      body: loanCreate,
                    });
                    if (res?.data?.submission?.id) {
                      setLatestLoanSubmission(res.data.submission);
                      setSign((prev) => ({
                        ...prev,
                        id: String(res.data.submission.id),
                      }));
                      setActiveTab("sign_loan");
                    } else {
                      await loadLatestLoan();
                    }
                  }}
                >
                  Ajukan Pinjaman
                </button>
              </div>
            </section>
          ) : null}

          {isAuthed && activeTab === "sign_loan" ? (
            <section className="card">
              <h2>Tanda Tangan Pinjaman</h2>
              <p className="hint">
                Isi tanda tangan pemohon dan/atau suami/istri sesuai requirement.
              </p>
              <div className="field">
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
                  placeholder="signature_base64"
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
                    Sign Submission
                  </button>
                </div>
              </div>
              {latestLoanSubmission ? (
                <div className="card">
                  <h3>Submission Terbaru</h3>
                  <pre>{JSON.stringify(latestLoanSubmission, null, 2)}</pre>
                </div>
              ) : null}
            </section>
          ) : null}

          {isAuthed && activeTab === "loans" ? (
            <>
              <section className="card">
                <h2>Daftar Pinjaman</h2>
                <div className="row">
                  <button type="button" onClick={loadLoans}>
                    Refresh
                  </button>
                  <button
                    className="ghost"
                    type="button"
                    onClick={() => setActiveTab("create_loan")}
                  >
                    Buat Pinjaman
                  </button>
                </div>
                <div className="grid">
                  {loans.map((loan) => (
                    <button
                      key={loan.id}
                      type="button"
                      className="card"
                      onClick={() => {
                        setSelectedLoan(loan);
                        loadLoanInstallments(loan.id);
                      }}
                    >
                      <h3>Loan #{loan.id}</h3>
                      <p className="hint">
                        {loan.status_label ? loan.status_label : `Status: ${loan.status}`}
                      </p>
                      <p className="meta">
                        Nominal: {loan.nominal_pinjaman ?? "-"}
                      </p>
                      <p className="meta">
                        Tenor: {loan.jangka_waktu ?? "-"} bulan
                      </p>
                      {loan.submission?.can_sign ? (
                        <p className="error">Perlu tanda tangan</p>
                      ) : null}
                    </button>
                  ))}
                </div>
              </section>
              {selectedLoan ? (
                <section className="card">
                  <h2>Detail Pinjaman #{selectedLoan.id}</h2>
                  <p className="hint">
                    {selectedLoan.status_label
                      ? selectedLoan.status_label
                      : `Status: ${selectedLoan.status}`}
                  </p>
                  <p className="meta">
                    Nominal: {selectedLoan.nominal_pinjaman ?? "-"} · Tenor:{" "}
                    {selectedLoan.jangka_waktu ?? "-"} bulan
                  </p>
                  {selectedLoan.submission?.can_sign ? (
                    <div className="row">
                      <button
                        type="button"
                        onClick={() => {
                          setSign((prev) => ({
                            ...prev,
                            id: String(selectedLoan.submission.id),
                          }));
                          setActiveTab("sign_loan");
                        }}
                      >
                        Tanda Tangani
                      </button>
                    </div>
                  ) : null}
                  <div className="grid">
                    {installments.map((inst) => (
                      <div key={inst.installment_no || inst.id} className="card">
                        <h3>Angsuran {inst.installment_no || inst.id}</h3>
                        <p className="hint">Status: {inst.status}</p>
                        <p className="meta">
                          Nominal: {inst.amount || inst.nominal || "-"}
                        </p>
                        <p className="meta">
                          Due: {inst.due_date || inst.due_at || inst.due || "-"}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}

          {isAuthed && activeTab === "installments" ? (
            <section className="card">
              <h2>Angsuran</h2>
              <p className="hint">
                {selectedLoan ? `Loan #${selectedLoan.id}` : "Pilih pinjaman"}
              </p>
              <div className="grid">
                {installments.map((inst) => (
                  <button
                    key={inst.installment_no || inst.id}
                    type="button"
                    className={
                      selectedInstallment?.id === inst.id ? "card active" : "card"
                    }
                    onClick={() => setSelectedInstallment(inst)}
                  >
                    <h3>Angsuran {inst.installment_no || inst.id}</h3>
                    <p className="hint">Status: {inst.status}</p>
                    <p className="meta">
                      Nominal: {inst.amount || inst.nominal || "-"}
                    </p>
                    <p className="meta">
                      Due: {inst.due_date || inst.due_at || inst.due || "-"}
                    </p>
                  </button>
                ))}
              </div>
              {selectedInstallment ? (
                <div className="card">
                  <h3>Upload Pembayaran</h3>
                  <div className="field">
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
                        setPayment((prev) => ({
                          ...prev,
                          note: event.target.value,
                        }))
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
                    <button type="button" onClick={handlePaymentSubmit}>
                      Kirim Pembayaran
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {isAuthed && activeTab === "savings" ? (
            <section className="card">
              <h2>Savings</h2>
              <div className="grid">
                <div className="card">
                  <h3>Summary</h3>
                  <p className="hint">Total: {savingsSummary?.total ?? "-"}</p>
                  <div className="grid">
                    {(savingsSummary?.by_type || []).map((item) => (
                      <div key={item.type} className="card">
                        <h3>{item.type}</h3>
                        <p className="hint">{item.total}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card">
                  <h3>History Bulanan</h3>
                  <div className="field">
                    <div className="row">
                      <input
                        value={savingsFilter.month}
                        onChange={(event) =>
                          setSavingsFilter((prev) => ({
                            ...prev,
                            month: event.target.value,
                          }))
                        }
                        placeholder="Month"
                        type="number"
                      />
                      <input
                        value={savingsFilter.year}
                        onChange={(event) =>
                          setSavingsFilter((prev) => ({
                            ...prev,
                            year: event.target.value,
                          }))
                        }
                        placeholder="Year"
                        type="number"
                      />
                    </div>
                    <button type="button" onClick={loadSavingsHistory}>
                      Load History
                    </button>
                  </div>
                  <div className="grid">
                    {(savingsHistory?.data || []).map((row) => (
                      <div key={row.id} className="card">
                        <h3>{row.type}</h3>
                        <p className="hint">{row.nominal || row.amount || "-"}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {isAuthed && activeTab === "resignation" ? (
            <section className="card">
              <h2>Resignation</h2>
              <div className="field">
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
                <button
                  type="button"
                  onClick={async () => {
                    const res = await request("/member-resignations", {
                      method: "POST",
                      body: resignation,
                    });
                    if (res?.data?.submission_id) {
                      setSign((prev) => ({
                        ...prev,
                        id: String(res.data.submission_id),
                      }));
                      setActiveTab("sign_resignation");
                    }
                  }}
                >
                  Ajukan Resign
                </button>
              </div>
            </section>
          ) : null}

          {isAuthed && activeTab === "profile" ? (
            <section className="card">
              <h2>Profil Member</h2>
              <div className="field">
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
                <button
                  type="button"
                  onClick={() =>
                    request("/member/me", {
                      method: "PATCH",
                      body: memberPatch,
                    })
                  }
                >
                  Simpan Profil
                </button>
              </div>
            </section>
          ) : null}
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
              <pre>{JSON.stringify(lastResponse.data, null, 2)}</pre>
            </>
          ) : (
            <p className="hint">Jalankan request pertama untuk melihat hasil.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
