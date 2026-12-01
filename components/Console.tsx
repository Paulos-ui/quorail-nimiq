"use client";
import { useLanguage as useUILanguage } from "./Preferences";
import PaymentReceipt from "./PaymentReceipt";
import PolygonUsdt from "./PolygonUsdt";
import ScanRecipientQR from "./ScanRecipientQR";
import RequestInbox from "./RequestInbox";
import AssetBalanceCard from "./AssetBalanceCard";
import { ApproxAmount } from "./LocalCurrency";
import Localized from "@/components/Localized";

import { useLanguage, PreferenceControls } from "./Preferences";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  LayoutDashboard,
  ListChecks,
  History,
  Settings2,
  Wallet,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Download,
  X,
  Check,
  AlertTriangle,
  ArrowDownLeft,
  Trash2,
  SlidersHorizontal,
  Home,
  Send,
  UsersRound,
  Gamepad2,
} from "lucide-react";
import { readWalletBalance, readWalletSnapshot } from "@/lib/balance";
import Brand from "./Brand";
import ForecastPanel from "./ForecastPanel";
import { decryptBackup } from "@/lib/secure-backup";
import BackupCard from "./BackupCard";
import RiskReview from "./RiskReview";
import ConnectionNotice from "./ConnectionNotice";
import { receiptCsv } from "@/lib/release-tools";
import DecisionAid from "./DecisionAid";
import {
  exampleScenario,
  scenarioLabels,
  type Scenario,
} from "@/lib/scenarios";
import ReserveIndicator from "./ReserveIndicator";
import AssistantPanel from "./AssistantPanel";
import SharePlan from "./SharePlan";
import {
  LUNA,
  nim,
  parseNim,
  validAddress,
  normalAddress,
  dateAfter,
  forecast,
  canFundPayment,
  settlePayment,
  emptyPlan,
  validatePlan,
  type Plan,
  type Payment,
} from "@/lib/finance";
import {
  connectWallet,
  checkNetwork,
  errorMessage,
  cancelled,
  explorerUrl,
  type Provider,
  type Network,
} from "@/lib/wallet";
import { storageKey, loadPlan, savePlan, downloadPlan } from "@/lib/storage";
import { rpc } from "@/lib/rpc";
import { verifyReceipt } from "@/lib/receipt";
import { isNimName, normalizeNimName } from "@/lib/nim-identity";

type Tab = "Overview" | "Payments" | "Activity";
const icons = {
  Overview: LayoutDashboard,
  Payments: ListChecks,
  Activity: History,
};
const short = (a: string) =>
  a.length > 20 ? `${a.slice(0, 9)}…${a.slice(-4)}` : a;
export default function Console() {
  const { tr: ui } = useUILanguage();

  const { tr } = useLanguage();
  const [importPassword, setImportPassword] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [paymentAsset, setPaymentAsset] = useState<"NIM" | "USDT">("NIM");
  const [sendChooser, setSendChooser] = useState(false);
  const [plan, setPlan] = useState<Plan>(emptyPlan);
  const planRef = useRef(plan);
  const [demo, setDemo] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("freelancer");
  const [address, setAddress] = useState("");
  const [accounts, setAccounts] = useState<string[]>([]);
  const [network, setNetwork] = useState<Network>("mainnet");
  const [balanceError, setBalanceError] = useState("");
  const [balanceChecked, setBalanceChecked] = useState("");
  const [formError, setFormError] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientLookup, setRecipientLookup] = useState("");
  const recipientInput = useRef<HTMLInputElement>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const provider = useRef<Provider | null>(null);
  const [message, setMessage] = useState("");
  const [modal, setModal] = useState<"add" | "settings" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const [reserveInvalid, setReserveInvalid] = useState(false);
  const [recovery, setRecovery] = useState("");
  const [filter, setFilter] = useState("");
  const [sendMode, setSendMode] = useState<"now" | "plan">("now");
  const formSubmitting = useRef(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const edited = plan.payments.find((p) => p.id === editing);
  const key = address ? storageKey(network, address) : "";
  const ready = demo || !!address;
  const payment = plan.payments.find((p) => p.id === selected);
  const total = forecast(balance ?? 0, plan);
  const impact = payment ? forecast(balance ?? 0, plan, payment) : null;
  const unresolved = plan.payments.find((p) =>
    ["submitting", "pending", "uncertain", "mismatch"].includes(p.status),
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if(params.get("asset")==="usdt") setPaymentAsset("USDT");
    if(params.get("tab")==="payments") setTab("Payments");
    if (params.get("demo") === "1") {
      const s = params.get("scenario");
      startDemo(s === "team" || s === "personal" ? s : "freelancer");
    }
  }, []);
  useEffect(() => {
    planRef.current = plan;
  }, [plan]);
  useEffect(() => {
    setAck(false);
    setReserveInvalid(false);
    setRecovery("");
  }, [selected]);
  useEffect(() => {
    if (!key || demo) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        try {
          const next = loadPlan(key);
          planRef.current = next;
          setPlan(next);
        } catch {
          setStorageError(true);
          setMessage(
            "Saved data changed or is unreadable. Export your records before reconnecting.",
          );
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, demo]);
  useEffect(() => {
    if (!modal && !selected) return;
    const prior = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>("[role=dialog]");
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busyRef.current) {
        setModal(null);
        setSelected(null);
      }
      if (e.key === "Tab") {
        const els = focusable();
        const first = els[0],
          last = els.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", onKey);
      prior?.focus();
    };
  }, [modal, selected]);
  function update(next: Plan, attemptUpdate = false) {
    if (!demo) {
      if (!key) throw new Error("Connect your wallet first.");
      const current = loadPlan(key);
      if (!attemptUpdate) {
        const protectedRecords = current.payments.filter(
          (p) => p.status !== "planned",
        );
        const ids = new Set(protectedRecords.map((p) => p.id));
        next = {
          ...next,
          payments: [
            ...next.payments.filter((p) => !ids.has(p.id)),
            ...protectedRecords,
          ],
        };
      }
      savePlan(key, next);
    }
    planRef.current = next;
    setPlan(next);
  }
  function startDemo(name: Scenario = "freelancer") {
    const sample = exampleScenario(name);
    setScenario(name);
    setSelected(null);
    provider.current = null;
    setAddress("");
    setAccounts([]);
    setDemo(true);
    setBalance(sample.balance);
    const p = sample.plan;
    setPlan(p);
    planRef.current = p;
    setMessage(
      "Example workspace. These are illustrative amounts. No payments can be sent.",
    );
    setStorageError(false);
  }
  async function connect() {
    if (!(window as Window & { nimiq?: unknown }).nimiq) {
      window.dispatchEvent(new Event("quorail-wallet-setup"));
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    try {
      const w = await connectWallet();
      provider.current = w.provider;
      setAccounts(w.accounts);
      setNetwork(w.network);
      await chooseAccount(w.accounts[0], w.network, w.provider);
      setDemo(false);
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const host = provider.current;
    if (!host || !address || demo || busy) return;
    const changed = () => {
      void refresh();
    };
    host.on("accountsChanged", changed);
    const visible = () => {
      if (document.visibilityState === "visible") changed();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      host.removeListener("accountsChanged", changed);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [address, demo, busy, network]);
  async function chooseAccount(a: string, n = network, p = provider.current) {
    if (!p) return;
    const k = storageKey(n, a);
    let saved: Plan;
    try {
      saved = loadPlan(k);
      savePlan(k, saved);
    } catch {
      setStorageError(true);
      throw new Error(
        "Local storage is unavailable or the saved plan is damaged. Do not send payments from this browser until this is resolved.",
      );
    }
    setStorageError(false);
    setAddress(a);
    setBalance(null);
    setBalanceError("");
    setBalanceChecked("");
    setPlan(saved);
    planRef.current = saved;
    setSelected(null);
    setMessage("Account connected. Checking its current balance…");
    try {
      const b = await readWalletBalance(p, a);
      setBalance(b);
      setBalanceChecked(new Date().toLocaleTimeString());
      setMessage(
        "Account connected. Confirm this same sending account in the wallet payment dialog.",
      );
    } catch (e) {
      const reason = errorMessage(e);
      setBalanceError(reason);
      setMessage(reason);
    }
  }
  function disconnect() {
    if (busyRef.current) return;
    provider.current?.disconnect();
    provider.current = null;
    setAddress("");
    setAccounts([]);
    setBalance(null);
    setDemo(false);
    setPlan(emptyPlan());
    setSelected(null);
    setMessage("Disconnected. Your saved plan stays on this device.");
  }
  async function refresh() {
    if (demo) {
      setMessage(
        "This is an example balance. Connect your wallet for live data.",
      );
      return;
    }
    if (!provider.current || busyRef.current) return;
    setBusy(true);
    busyRef.current = true;
    try {
      checkNetwork(network);
      setBalance(null);
      setBalanceError("");
      const b = await readWalletBalance(provider.current, address);
      setBalance(b);
      setBalanceChecked(new Date().toLocaleTimeString());
      setMessage("Balance refreshed from Nimiq Pay.");
    } catch (e) {
      setBalance(null);
      setBalanceError(errorMessage(e));
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  async function send(direct?: Payment) {
    const p = direct ?? payment;
    if (!navigator.onLine) {
      setMessage("Reconnect before sending a payment.");
      return;
    }
    if (
      !p ||
      demo ||
      !provider.current ||
      busyRef.current ||
      (!direct && !ack) ||
      storageError
    )
      return;
    const host = provider.current;
    setBusy(true);
    busyRef.current = true;
    setMessage("");
    try {
      if (!navigator.locks)
        throw new Error(
          "Update your wallet WebView. Secure payment locking is unavailable on this device.",
        );
      await navigator.locks.request(
        key,
        { ifAvailable: true },
        async (lock) => {
          if (!lock)
            throw new Error(
              "Another Quorail window is processing this wallet.",
            );
          checkNetwork(network);
          const stored = loadPlan(key);
          const latest = direct
            ? validatePlan({ ...stored, payments: [...stored.payments, direct] })
            : stored;
          const target = latest.payments.find((x) => x.id === p.id);
          if (!target || target.status !== "planned")
            throw new Error(
              "This payment has already been attempted. Check Activity.",
            );
          if(target.id.startsWith("request:")) throw new Error("Pay this bill from its request link in the payment inbox.");
          if (
            latest.payments.some((x) =>
              ["submitting", "pending", "uncertain", "mismatch"].includes(
                x.status,
              ),
            )
          )
            throw new Error(
              "Resolve the existing payment in Activity before sending another.",
            );
          let b: number;
          let expectedSender: string;
          try {
            const snapshot = await readWalletSnapshot(host, address);
            b = snapshot.balance;
            expectedSender = snapshot.source;
          } catch (e) {
            setBalance(null);
            setBalanceError(errorMessage(e));
            throw e;
          }
          setBalanceError("");
          setBalanceChecked(new Date().toLocaleTimeString());
          setBalance(b);
          // Re-resolve the name before sending, if this payment was created with a name.
          // A recipient change must stop the transaction rather than silently redirect funds.
          if (target.note?.startsWith("nim-name:")) {
            const name = target.note.slice("nim-name:".length);
            const response = await fetch(`/api/nim-name?name=${encodeURIComponent(name)}`, { cache: "no-store" });
            const data = await response.json();
            if (!response.ok || !validAddress(data.address) || normalAddress(data.address) !== normalAddress(target.recipient))
              throw new Error("The .nim name could not be verified or now points to another address. Payment blocked. Review the recipient before continuing.");
          }
          if (!canFundPayment(b, target.amount + target.fee))
            throw new Error("Insufficient NIM for the payment and fee.");
          const claimed = {
            ...latest,
            payments: latest.payments.map((x) =>
              x.id === p.id
                ? { ...x, status: "submitting" as const, expectedSender }
                : x,
            ),
          };
          update(claimed, true);
          if (direct) {
            setModal(null);
            setTab("Activity");
          }
          let hash: string;
          try {
            hash = await host.sendBasicTransaction({
              recipient: target.recipient,
              value: target.amount,
              fee: target.fee,
            });
          } catch (e) {
            const next = {
              ...claimed,
              payments: claimed.payments.map((x) =>
                x.id === p.id
                  ? {
                      ...x,
                      status: cancelled(e)
                        ? ("planned" as const)
                        : ("uncertain" as const),
                    }
                  : x,
              ),
            };
            update(next, true);
            throw e;
          }
          if (!/^[a-f0-9]{64}$/i.test(hash)) {
            update(
              {
                ...claimed,
                payments: claimed.payments.map((x) =>
                  x.id === p.id ? { ...x, status: "uncertain" as const } : x,
                ),
              },
              true,
            );
            throw new Error(
              "The wallet returned an unexpected result. Check wallet history before doing anything else.",
            );
          }
          let latestAfter = claimed;
          try {
            latestAfter = loadPlan(key);
          } catch {}
          const submitted = {
            ...latestAfter,
            payments: latestAfter.payments.map((x) =>
              x.id === p.id ? { ...x, status: "pending" as const, hash } : x,
            ),
          };
          // Keep the hash in UI memory even if storage fails after broadcast. Never resend.
          planRef.current = submitted;
          setPlan(submitted);
          try {
            savePlan(key, submitted);
          } catch {
            setStorageError(true);
            setMessage(
              `Payment submitted but storage failed. Export your plan now. Transaction: ${hash}`,
            );
            return;
          }
          setMessage(
            "Payment pending. Quorail checks its receipt every 12 seconds while this page is visible. Approval alone does not confirm payment.",
          );
          setTab("Activity");
          setSelected(null);
        },
      );
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  async function checkReceipt(p: Payment, hash = p.hash, openReceipt = false) {
    if (!hash || busyRef.current) return;
    setBusy(true);
    busyRef.current = true;
    try {
      if (!/^[a-f0-9]{64}$/i.test(hash))
        throw new Error(
          "Enter the 64-character transaction hash from your wallet history.",
        );
      checkNetwork(network);
      const raw = await rpc(network, "getTransactionByHash", [hash]);
      const result = verifyReceipt(raw, { ...p, hash }, address, network);
      const latest = demo ? planRef.current : loadPlan(key);
      const next = settlePayment(latest, p.id, {
        hash,
        status: result.status,
        sender: result.sender,
        fee: result.fee ?? p.fee,
        feeVerified: result.fee !== undefined,
        confirmedAt:
          result.status === "confirmed"
            ? p.confirmedAt || new Date().toISOString()
            : undefined,
      });
      update(next, true);
      if (openReceipt && result.status === "confirmed") setSelected(p.id);
      if (result.status === "confirmed" && provider.current) {
        try {
          setBalance(await readWalletBalance(provider.current, address));
          setBalanceError("");
          setBalanceChecked(new Date().toLocaleTimeString());
        } catch (e) {
          setBalance(null);
          setBalanceError(errorMessage(e));
        }
      }
      setMessage(
        result.status === "confirmed"
          ? "Payment confirmed on chain. Recipient, amount, network and sender match."
          : result.status === "mismatch"
            ? "Receipt does not match this plan. Inspect the transaction in the explorer. Sending stays paused."
            : result.status === "failed"
              ? "The transaction was included but execution failed. Inspect the receipt before planning another payment."
              : "No successful inclusion verified yet. Wait and check again.",
      );
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  useEffect(() => {
    if (demo || !address || storageError) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible" || busyRef.current) return;
      const pending = planRef.current.payments.find(
        (p) => p.status === "pending" && p.hash,
      );
      if (pending) void checkReceipt(pending);
    }, 12000);
    return () => clearInterval(timer);
  }, [demo, address, network, storageError]);
  const directSend = sendMode === "now" && !editing && !demo;
  async function addPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (formSubmitting.current || busyRef.current) return;
    formSubmitting.current = true;
    setFormError("");
    try {
      const d = new FormData(e.currentTarget);
      let amount: number, fee: number;
      try {
        amount = parseNim(String(d.get("amount")));
      } catch {
        throw new Error(
          "Amount: enter a NIM value such as 5000 or 0.5, with no leading zeros and no more than 5 decimal places.",
        );
      }
      try {
        fee = parseNim(String(d.get("fee")));
      } catch {
        throw new Error(
          "Fee: enter 0, 0.5 or 5, not 05. Fees are in NIM. Quorail will not guess the amount you intended.",
        );
      }
      const typedRecipient = String(d.get("recipient")).trim();
      let recipient = typedRecipient;
      if (isNimName(typedRecipient)) {
        const response = await fetch(`/api/nim-name?name=${encodeURIComponent(normalizeNimName(typedRecipient))}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok || !validAddress(data.address)) throw new Error(data.error || "Unable to resolve this .nim name.");
        recipient = data.address;
        // Store the immutable address for commitments and receipts. The name is display-only.
      }
      if (!validAddress(recipient))
        throw new Error("Enter a valid Nimiq address, including its checksum.");
      if (amount <= 0)
        throw new Error("Payment amount must be greater than zero.");
      if (normalAddress(recipient) === normalAddress(address))
        throw new Error("Use a recipient other than your planning account.");
      const due = directSend ? dateAfter(0) : String(d.get("due"));
      const p: Payment = {
        id: editing || crypto.randomUUID(),
        title: String(d.get("title")).trim(),
        recipient,
        note: isNimName(typedRecipient) ? `nim-name:${normalizeNimName(typedRecipient)}` : undefined,
        amount,
        fee,
        due,
        priority: directSend ? "normal" : d.get("priority") as Payment["priority"],
        recurrence:
          directSend || d.get("recurrence") === "once"
            ? undefined
            : (d.get("recurrence") as Payment["recurrence"]),
        anchorDay: Number(due.slice(-2)),
        seriesId: edited?.seriesId,
        status: "planned",
        created: new Date().toISOString(),
      };
      if (directSend) {
        await send(p);
        return;
      }
      const next = validatePlan({
        ...planRef.current,
        payments: editing
          ? planRef.current.payments.map((x) => (x.id === editing ? p : x))
          : [...planRef.current.payments, p],
      });
      update(next);
      setModal(null);
      setSelected(p.id);
      setEditing(null);
      setMessage(editing ? "Payment updated." : "Payment added to your plan.");
    } catch (e) {
      setFormError(errorMessage(e));
      setMessage(errorMessage(e));
    } finally {
      formSubmitting.current = false;
    }
  }
  function settings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const d = new FormData(e.currentTarget);
      update(
        validatePlan({
          ...planRef.current,
          reserve: parseNim(String(d.get("reserve"))),
          horizon: Number(d.get("horizon")),
        }),
      );
      setModal(null);
      setMessage("Planning preferences saved.");
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  function remove(p: Payment) {
    try {
      if (p.status !== "planned")
        throw new Error("Attempted payments are retained for reconciliation.");
      update({
        ...planRef.current,
        payments: planRef.current.payments.filter((x) => x.id !== p.id),
      });
      setSelected(null);
      setMessage("Planned payment removed.");
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 750000) throw new Error("Plan file is too large.");
      let data = JSON.parse(await file.text());
      if (data?.format === "quorail-encrypted") {
        if (!importPassword)
          throw new Error(
            "Enter your backup password in Planning settings, then select the file again.",
          );
        data = await decryptBackup(data, importPassword);
        setImportPassword("");
      }
      if (
        data.network !== network ||
        normalAddress(data.address) !== normalAddress(address)
      )
        throw new Error(
          "This backup belongs to a different wallet or network.",
        );
      const incoming = validatePlan(data.plan);
      const current = planRef.current;
      const ids = new Set(current.payments.map((p) => p.id));
      const extra = incoming.payments
        .filter((p) => !ids.has(p.id))
        .map((p) => ({
          ...p,
          status:
            p.status === "planned"
              ? ("planned" as const)
              : ("uncertain" as const),
        }));
      update(
        validatePlan({ ...current, payments: [...current.payments, ...extra] }),
      );
      setMessage(
        "New records imported. Existing records were preserved. Imported payment attempts require receipt verification.",
      );
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }
  const assetSelector = (                    <div className="asset-switch" role="group" aria-label="Payment currency">
                      <button type="button" className={paymentAsset === "NIM" ? "active" : ""} aria-pressed={paymentAsset === "NIM"} onClick={() => setPaymentAsset("NIM")}>NIM <small>Nimiq</small></button>
                      <button type="button" className={paymentAsset === "USDT" ? "active" : ""} aria-pressed={paymentAsset === "USDT"} onClick={() => setPaymentAsset("USDT")}>USDT <small>Polygon</small></button>
                    </div>);
  return (
    <div className="app-shell">
      <nav className="quorail-mobile-dock" aria-label="Quorail mobile navigation">
        <button type="button" className={tab === "Overview" ? "dock-item selected" : "dock-item"} aria-current={tab === "Overview" ? "page" : undefined} onClick={() => { setTab("Overview"); setSelected(null); setSendChooser(false); }}><Home size={21}/><span>{tr("Overview")}</span></button>
        <button type="button" className="dock-item dock-send" aria-label="Send NIM or USDT" aria-expanded={sendChooser} onClick={() => setSendChooser(!sendChooser)}><span className="dock-send-icon"><Send size={23}/></span><span>{ui("Send")}</span></button>
        <button type="button" className={tab === "Payments" ? "dock-item selected" : "dock-item"} aria-current={tab === "Payments" ? "page" : undefined} onClick={() => { setTab("Payments"); setSelected(null); setSendChooser(false); }}><ListChecks size={21}/><span>{tr("Payments")}</span></button>
        <button type="button" className={tab === "Activity" ? "dock-item selected" : "dock-item"} aria-current={tab === "Activity" ? "page" : undefined} onClick={() => { setTab("Activity"); setSelected(null); setSendChooser(false); }}><History size={21}/><span>{tr("Activity")}</span></button>
      </nav>
      {sendChooser && <div className="quorail-send-layer"><button className="quorail-send-scrim" aria-label="Close send options" onClick={() => setSendChooser(false)}/><section className="quorail-send-menu" aria-label="Choose payment asset"><div className="quorail-send-menu-head"><img src="/quorail-mark.svg" width="29" height="29" alt=""/><strong>{ui("Choose how to pay")}</strong><button type="button" aria-label="Close" onClick={() => setSendChooser(false)}><X size={19}/></button></div><button type="button" onClick={() => {setSendChooser(false);setPaymentAsset("NIM");setTab("Payments");setSelected(null);if(ready){setEditing(null);setSendMode("now");setMessage("");setModal("add");}}}><span className="quorail-asset-icon">N</span><span><strong>NIM</strong><small>{ui("Nimiq Pay payment")}</small></span><ArrowRight size={18}/></button><button type="button" onClick={() => {setSendChooser(false);setPaymentAsset("USDT");setTab("Payments");setSelected(null);}}><span className="quorail-asset-icon usdt">₮</span><span><strong>USDT</strong><small>{ui("Polygon wallet payment")}</small></span><ArrowRight size={18}/></button><p>{ui("Every transfer requires approval in the relevant wallet.")}</p></section></div>}
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-label">
          <Localized text={"YOUR PAYMENT PERSPECTIVE"} />
        </div>
        <nav>
          {(["Overview", "Payments", "Activity"] as Tab[]).map((t) => {
            const Icon = icons[t];
            return (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => {
                  setTab(t);
                  setSelected(null);
                }}
              >
                <Icon size={19} />
                {tr(t)}
                {t === "Payments" && (
                  <span>
                    {plan.payments.filter((p) => p.status === "planned").length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <Link href="/play/" className="button outline sidebar-shortcut" aria-label={ui("Play room ↗")} title={ui("Play room ↗")}>
          <Gamepad2 size={20} aria-hidden="true" />
          <span><Localized text="Play room ↗" /></span>
        </Link>
        <Link href="/shared/" className="button outline sidebar-shortcut" aria-label={ui("Shared boards ↗")} title={ui("Shared boards ↗")}>
          <UsersRound size={20} aria-hidden="true" />
          <span><Localized text="Shared boards ↗" /></span>
        </Link>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="small-star">✳</span>
            <p>
              {" "}
              <Localized text={"A little clarity."} /> <br />
              <Localized text={"A better next move."} />{" "}
            </p>
          </div>
          <Link href="/docs/">
            {tr("Field guide")} <ArrowUpRight size={15} />
          </Link>
          <span className="powered">
            <i /> <Localized text={"BUILT FOR NIMIQ PAY"} />{" "}
          </span>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-header">
          <div className="page-context"><span className="quorail-header-brand"><img src="/quorail-mark.svg" alt="" width="25" height="25"/><strong>quorail</strong></span>
            <span className="breadcrumb">
              <Localized text={"Workspace /"} />
            </span>{" "}
            <Localized text={tab} />
          </div>
          <div className="header-actions">
            <PreferenceControls />
            <div className="wallet-controls">
              {demo ? (
                <span className="pill demo-pill">
                  <Localized text={"Example mode"} />
                </span>
              ) : address ? (
                <span className="pill">
                  <i />
                  {network}
                </span>
              ) : (
                <span className="pill">
                  <Localized text={"Wallet not connected"} />
                </span>
              )}
              {ready && (
                <button
                  className="icon-button"
                  aria-label={ui("Planning settings")}
                  onClick={() => setModal("settings")}
                >
                  <Settings2 size={19} />
                </button>
              )}
              {address ? (
                <button
                  className="button small outline"
                  disabled={busy}
                  onClick={disconnect}
                >
                  <LogOut size={15} />
                  <span>
                    <Localized text={"Disconnect"} />
                  </span>
                </button>
              ) : (
                <button
                  className="button small dark"
                  disabled={busy}
                  onClick={connect}
                >
                  <Wallet size={16} />
                  <Localized text={busy ? "Connecting…" : "Connect wallet"} />
                </button>
              )}
            </div>
          </div>
        </header>
        <main className="workspace">
          <div className={tab === "Overview" ? "workspace-title overview-title" : "workspace-title"}>
            <div>
              <span className="eyebrow">
                <Localized
                  text={
                    tab === "Overview"
                      ? "YOUR MONEY, WITH CONTEXT"
                      : tab === "Payments"
                        ? "EVERY COMMITMENT IN VIEW"
                        : "FOLLOW THE EVIDENCE"
                  }
                />
              </span>
              <h1>
                <Localized
                  text={
                    tab === "Overview"
                      ? "A clearer next move."
                      : tab === "Payments"
                        ? "The plan ahead."
                        : "Every move, recorded."
                  }
                />
              </h1>
              <p>
                <Localized
                  text={
                    tab === "Overview"
                      ? "See what is yours to use, and what already has a purpose."
                      : tab === "Payments"
                        ? "Give each payment a place. Preview its impact before sending."
                        : "Submitted is not the same as confirmed. Check the chain."
                  }
                />
              </p>
            </div>
            {ready && (
              <button
                className="button dark"
                onClick={() => {
                  setEditing(null);
                  setSendMode("now");
                  setMessage("");
                  setModal("add");
                }}
                disabled={busy || storageError}
              >
                <Plus size={18} /> <Localized text={"Add payment"} />{" "}
              </button>
            )}
          </div>
          {message && (
            <div className="notice" role="status">
              <span>
                <Localized text={message} />
              </span>
              <button
                aria-label={ui("Dismiss notice")}
                onClick={() => setMessage("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {!ready && tab==="Payments" && assetSelector}
          {!ready && tab==="Payments" && paymentAsset==="USDT" ? <PolygonUsdt inbox/> : !ready ? (
            <section className="connect-panel">
              <div className="connect-art">
                <span className="large-glyph">
                  <Localized text={"Q"} />
                </span>
                <span className="orbit-ring" />
              </div>
              <div>
                <span className="eyebrow">
                  <Localized text={"START WITH YOUR WALLET"} />
                </span>
                <h2>
                  {" "}
                  <Localized text={"Know what comes"} /> <br />
                  <em>
                    <Localized text={"after the payment."} />
                  </em>
                </h2>
                <p>
                  {" "}
                  <Localized
                    text={
                      "Connect inside Nimiq Pay to read your balance and start a private plan on this device. You approve every payment in your wallet."
                    }
                  />{" "}
                </p>
                <div className="row wrap">
                  <button
                    className="button dark"
                    onClick={connect}
                    disabled={busy}
                  >
                    <Wallet size={18} />
                    {tr("Connect Nimiq Pay")}
                  </button>
                  <button
                    className="button outline"
                    onClick={() => startDemo()}
                    disabled={busy}
                  >
                    {tr("Explore example")} <ArrowRight size={16} />
                  </button>
                </div>
                <button
                  className="text-link"
                  onClick={() =>
                    window.dispatchEvent(new Event("quorail-wallet-setup"))
                  }
                >
                  {tr("Get Nimiq Pay")} <ArrowUpRight size={15} />
                </button>
                <small>
                  {" "}
                  <Localized
                    text={
                      "Plans are stored locally, unencrypted. Export a backup before clearing browser data. Read the"
                    }
                  />
                  <Localized text={" "} />
                  <Link href="/docs/#privacy">
                    <Localized text={"privacy guide"} />
                  </Link>
                  .
                </small>
              </div>
            </section>
          ) : (
            <>
              {demo && (
                <section className="scenario-picker">
                  <label>
                    {" "}
                    <Localized text={"Explore an example"} />{" "}
                    <select
                      value={scenario}
                      onChange={(e) => startDemo(e.target.value as Scenario)}
                    >
                      {Object.entries(scenarioLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                          <Localized text={label} />
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="helper">
                    {exampleScenario(scenario).note}{" "}
                    <Localized
                      text={
                        "Switching examples resets example edits only. No funds move."
                      }
                    />{" "}
                  </p>
                </section>
              )}
              {unresolved && (
                <div className="notice warning">
                  <AlertTriangle size={18} />
                  <span>
                    {" "}
                    <Localized
                      text={
                        "A payment needs reconciliation. New sends are paused until its outcome is verified."
                      }
                    />{" "}
                  </span>
                  <button
                    className="text-link"
                    onClick={() => { setTab("Activity"); setSelected(unresolved.id); }}
                  >
                    {" "}
                    <Localized text={"View payment"} />{" "}
                  </button>
                </div>
              )}
              {tab === "Overview" && (
                <>
                  <div className="overview-grid">
                    <AssetBalanceCard
                      nimBalance={balance}
                      nimCommitted={total.obligations}
                      nimReserve={plan.reserve}
                      horizon={plan.horizon}
                      onSettings={() => setModal("settings")}
                    />
                    <div className="overview-after-wallet">              <ConnectionNotice />
              <div className="plan-signal">
                <ReserveIndicator
                  available={total.available}
                  reserve={plan.reserve}
                  known={balance !== null}
                />
              </div>
                  {!demo && (
                    <div className="balance-health" role="status">
                      <b>
                        <Localized
                          text={network === "testnet" ? "Testnet" : "Mainnet"}
                        />{" "}
                        <Localized text={"· Nimiq Pay balance"} />{" "}
                      </b>
                      <p>
                        {tr(
                          balanceError ||
                            (balance === null
                              ? "Balance unavailable. Use Refresh to retry."
                              : `Last checked ${balanceChecked || "this session"}. Read from Nimiq Pay’s current payment account. Incoming top-ups may still be pending.`),
                        )}
                      </p>
                      {balance === 0 && (
                        <p>
                          {" "}
                          <Localized
                            text={
                              "If Nimiq Pay shows funds elsewhere, select the funded account above. A valid zero response is not replaced with an assumed wallet total."
                            }
                          />{" "}
                        </p>
                      )}
                      {balance === null && (
                        <button
                          className="button outline"
                          disabled={busy}
                          onClick={refresh}
                        >
                          <Localized
                            text={busy ? "Checking wallet…" : "Retry balance"}
                          />
                        </button>
                      )}
                    </div>
                  )}
</div>
                    <div className="overview-guidance">
              <details className="quick-path">
                <summary>
                  <Localized text={"Your first real payment: four steps"} />
                </summary>
                <ol>
                  <li>
                    <Localized
                      text={
                        "Add a commitment with a recipient you have checked."
                      }
                    />
                  </li>
                  <li>
                    <Localized
                      text={"Preview the buffer and set your reserve."}
                    />
                  </li>
                  <li>
                    <Localized
                      text={
                        "Approve personally in Nimiq Pay, checking the sender."
                      }
                    />
                  </li>
                  <li>
                    {" "}
                    <Localized
                      text={
                        "Keep the workspace open for receipt verification. Open Activity to export records."
                      }
                    />{" "}
                  </li>
                </ol>
                <p className="helper">
                  {" "}
                  <Localized
                    text={
                      "A returned hash is pending until verified. Network timing varies."
                    }
                  />{" "}
                </p>
              </details>
              {address && (
                <div className="account-strip">
                  <span>
                    <Wallet size={14} /> {tr("Planning account")}
                  </span>
                  <select
                    aria-label={ui("Planning account")}
                    value={address}
                    disabled={busy}
                    onChange={async (e) => {
                      setBusy(true);
                      busyRef.current = true;
                      try {
                        await chooseAccount(e.target.value);
                      } catch (err) {
                        setMessage(errorMessage(err));
                      } finally {
                        setBusy(false);
                        busyRef.current = false;
                      }
                    }}
                  >
                    {accounts.slice(0, 1).map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  <button
                    className="text-link"
                    onClick={refresh}
                    disabled={busy}
                  >
                    <RefreshCw size={14} />
                    {tr("Refresh")}
                  </button>
                </div>
              )}
                    </div>
                    <section className="available-card">
                      <div className="card-label">
                        <span>
                          <Localized text={"AFTER RECORDED COMMITMENTS"} />
                        </span>
                        <ArrowUpRight size={20} />
                      </div>
                      <span className="available-title">
                        <Localized text={"Room to move"} />
                      </span>
                      <div
                        className={
                          "available-number " +
                          (total.available < 0 ? "danger-text" : "")
                        }
                      >
                        <Localized
                          text={
                            balance === null ? "Unknown" : nim(total.available)
                          }
                        />
                        <small>
                          <Localized text={balance === null ? "" : "NIM"} />
                        </small>
                      </div>
                      <p>
                        <Localized
                          text={
                            total.available < 0
                              ? "Your upcoming commitments exceed the amount available above your reserve."
                              : "The balance left after recorded payments and your reserve target."
                          }
                        />
                      </p>
                      <div className="available-footer">
                        <ShieldCheck size={16} />
                        <Localized
                          text={"A planning guide. Funds are not locked."}
                        />{" "}
                      </div>
                    </section>
                  </div>
                  <ForecastPanel plan={plan} balance={balance} />
                  <RiskReview plan={plan} balance={balance} />
                  <SharePlan
                    plan={plan}
                    address={address}
                    network={network}
                    demo={demo}
                  />
                  <section className="section-heading">
                    <div>
                      <span className="eyebrow">
                        <Localized text={"UP NEXT"} />
                      </span>
                      <h2>
                        <Localized text={"Your money has a plan."} />
                      </h2>
                    </div>
                    <button
                      className="text-link"
                      onClick={() => setTab("Payments")}
                    >
                      {" "}
                      <Localized text={"All payments"} />{" "}
                      <ArrowRight size={16} />
                    </button>
                  </section>
                </>
              )}
              {tab !== "Activity" ? (
                <>
                  {tab === "Payments" && (
                    assetSelector
                  )}
                  {tab === "Payments" && paymentAsset === "NIM" && !demo && address &&
                    <RequestInbox key={key} address={address} network={network} balance={balance} plan={plan}/>}
                  {tab === "Payments" && paymentAsset === "USDT" && <PolygonUsdt inbox={!demo} />}
                  {(tab === "Overview" || paymentAsset === "NIM") && <section className="payment-list">
                  {tab === "Payments" && (
                    <div className="list-toolbar">
                      <input
                        aria-label={ui("Search payments")}
                        placeholder={ui("Find a payment…")}
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      />
                      <span>
                        {plan.payments.length} <Localized text={"recorded"} />
                      </span>
                    </div>
                  )}
                  {plan.payments
                    .filter(
                      (p) =>
                        p.status !== "confirmed" &&
                        p.title.toLowerCase().includes(filter.toLowerCase()),
                    )
                    .sort((a, b) => a.due.localeCompare(b.due))
                    .slice(0, tab === "Overview" ? 4 : 500)
                    .map((p) => (
                      <button
                        className="payment-row"
                        key={p.id}
                        onClick={() => setSelected(p.id)}
                      >
                        <span
                          className={
                            "payment-icon " +
                            (p.priority === "essential" ? "essential" : "")
                          }
                        >
                          <ArrowUpRight size={20} />
                        </span>
                        <span className="payment-name">
                          <b>{demo ? tr(p.title) : p.title}</b>
                          <small>
                            <Localized
                              text={
                                p.priority === "essential"
                                  ? "Essential commitment"
                                  : "Planned payment"
                              }
                            />
                            <Localized text={" "} />· {p.due}
                          </small>
                        </span>
                        <span className={"payment-status " + p.status}>
                          <Localized text={p.status} />
                        </span>
                        <span className="payment-amount">
                          {nim(p.amount)}{" "}
                          <ApproxAmount amount={p.amount} />
                          <small>
                            <Localized text={"NIM"} />
                          </small>
                        </span>
                        <ArrowRight size={17} />
                      </button>
                    ))}
                  {!plan.payments.some(
                    (p) =>
                      p.status !== "confirmed" &&
                      p.title.toLowerCase().includes(filter.toLowerCase()),
                  ) && (
                    <div className="empty-state">
                      <ListChecks size={28} />
                      <h3>
                        <Localized
                          text={
                            filter
                              ? "No matching payments"
                              : "Make space for your first commitment."
                          }
                        />
                      </h3>
                      <p>
                        {" "}
                        <Localized
                          text={
                            "Add a recipient, an amount and a due date to see the bigger picture."
                          }
                        />{" "}
                      </p>
                      <button
                        className="text-link"
                        onClick={() => {
                          setEditing(null);
                          setSendMode("plan");
                          setMessage("");
                          setModal("add");
                        }}
                      >
                        {" "}
                        <Localized text={"Add a payment"} /> <Plus size={16} />
                      </button>
                    </div>
                  )}
                </section>}
                </>
              ) : (
                <section className="activity-list">
                  <BackupCard
                    plan={plan}
                    network={network}
                    address={address || "example"}
                  />
                  <div className="list-toolbar">
                    <span>
                      <Localized text={"PAYMENT RECORDS"} />
                    </span>
                    <button
                      className="text-link"
                      disabled={
                        !plan.payments.some(
                          (p) => p.status === "confirmed" && p.hash,
                        )
                      }
                      onClick={() => {
                        const url = URL.createObjectURL(
                          new Blob([receiptCsv(plan, network, address)], {
                            type: "text/csv;charset=utf-8",
                          }),
                        );
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = "quorail-verified-receipts.csv";
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                    >
                      {" "}
                      <Localized text={"Export verified CSV"} />{" "}
                    </button>
                    <button
                      className="text-link"
                      onClick={() =>
                        downloadPlan(plan, network, address || "example")
                      }
                    >
                      <Download size={16} />{" "}
                      <Localized text={"Export records"} />{" "}
                    </button>
                  </div>
                  {plan.payments
                    .filter((p) => p.status !== "planned")
                    .map((p) => (
                      <article className="activity-card" key={p.id}>
                        <div className="row">
                          <span className="payment-icon">
                            {p.status === "confirmed" ? (
                              <Check size={20} />
                            ) : (
                              <History size={20} />
                            )}
                          </span>
                          <div className="grow">
                            <h3>{demo ? tr(p.title) : p.title}</h3>
                            <span className={"payment-status " + p.status}>
                              <Localized text={p.status} />
                            </span>
                          </div>
                          <b>
                            {nim(p.amount)} <Localized text={"NIM"} />
                          </b>
                        </div>
                        <p>
                          <Localized
                            text={
                              p.hash
                                ? short(p.hash)
                                : "No transaction hash recorded. Check Nimiq Pay payment history."
                            }
                          />
                        </p>
                        <div className="row wrap">
                          {p.hash && (
                            <>
                              <a
                                className="text-link"
                                href={explorerUrl(network, p.hash)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {" "}
                                <Localized text={"View transaction"} />{" "}
                                <ArrowUpRight size={15} />
                              </a>
                              <button
                                className="button small outline"
                                disabled={busy}
                                onClick={() =>
                                  p.status === "confirmed"
                                    ? setSelected(p.id)
                                    : checkReceipt(p, p.hash, true)
                                }
                              >
                                {" "}
                                <Localized
                                  text={
                                    p.status === "confirmed"
                                      ? "View receipt"
                                      : "Check receipt"
                                  }
                                />{" "}
                              </button>
                            </>
                          )}
                          <button
                            className="text-link"
                            onClick={() => setSelected(p.id)}
                          >
                            {" "}
                            <Localized text={"Details"} />{" "}
                            <ArrowRight size={15} />
                          </button>
                        </div>
                      </article>
                    ))}
                  {!plan.payments.some((p) => p.status !== "planned") && (
                    <div className="empty-state">
                      <History size={30} />
                      <h3>
                        <Localized text={"No payment attempts yet."} />
                      </h3>
                      <p>
                        <Localized
                          text={
                            demo
                              ? "Example mode never sends transactions or creates fake receipts."
                              : "Your first wallet-approved payment will appear here."
                          }
                        />
                      </p>
                    </div>
                  )}
                  </section>
              )}
              {tab === "Overview" && (
                <div className="insight-strip">
                  <span className="small-star">✳</span>
                  <div>
                    <b>
                      <Localized
                        text={"A balance is a number. A plan is perspective."}
                      />
                    </b>
                    <p>
                      {" "}
                      <Localized
                        text={
                          "Your forecast includes recorded commitments within"
                        }
                      />
                      <Localized text={" "} />
                      {plan.horizon}{" "}
                      <Localized
                        text={"days. Unrecorded spending changes the picture."}
                      />{" "}
                    </p>
                  </div>
                  <Link href="/docs/" className="text-link">
                    {" "}
                    <Localized text={"How it works"} />{" "}
                    <ArrowUpRight size={16} />
                  </Link>
                </div>
              )}
            </>
          )}
          <div className="workspace-footer">
            <span>
              <Localized text={"QUORAIL / A CONSIDERED WAY TO PAY"} />
            </span>
            <Link href="/shared/">
              <Localized text={"Shared boards"} />
            </Link>
            <Link href="/docs/#privacy">
              <Localized text={"Local plans. Clear boundaries."} />
            </Link>
          </div>
        </main>
      </div>
      {modal && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!busy) setModal(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={modal === "add" ? "Add payment" : "Planning settings"}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <span className="eyebrow">
                <Localized
                  text={
                    modal === "add"
                      ? directSend ? "QUORAIL" : "MAKE IT PART OF THE PLAN"
                      : "SET YOUR PERSPECTIVE"
                  }
                />
              </span>
              <button
                className="icon-button"
                aria-label={ui("Close dialog")}
                onClick={() => setModal(null)}
              >
                <X />
              </button>
            </div>
            <h2>
              <Localized
                text={
                  modal === "add"
                    ? editing
                      ? "Refine your commitment."
                      : directSend ? "Send payment" : "A new commitment."
                    : "Your planning preferences."
                }
              />
            </h2>
            {message && (
              <p role="status" className="form-message">
                <Localized text={message} />
              </p>
            )}
            {modal === "add" && !editing && (
              <div className="asset-switch" role="group" aria-label="Choose payment currency">
                <button type="button" className={paymentAsset === "NIM" ? "active" : ""} aria-pressed={paymentAsset === "NIM"} onClick={() => setPaymentAsset("NIM")}>NIM <small>Nimiq</small></button>
                <button type="button" className={paymentAsset === "USDT" ? "active" : ""} aria-pressed={paymentAsset === "USDT"} onClick={() => setPaymentAsset("USDT")}>USDT <small>Polygon</small></button>
              </div>
            )}
            {modal === "add" && !editing && !demo && paymentAsset === "NIM" && (
              <div className="asset-switch" role="group" aria-label="Payment mode">
                {(["now", "plan"] as const).map(mode => (
                  <button key={mode} type="button" className={sendMode === mode ? "active" : ""}
                    aria-pressed={sendMode === mode} onClick={() => {setSendMode(mode); setFormError(""); setMessage("");}}>
                    {ui(mode === "now" ? "Pay now" : "Plan with reserve")}
                  </button>
                ))}
              </div>
            )}
            {modal === "add" && !editing && paymentAsset === "USDT" ? (
              <div className="modal-usdt"><p className="helper">Send USDT from a compatible Polygon wallet. NIM planning balances and reserves remain separate.</p><PolygonUsdt /></div>
            ) : modal === "add" ? (
              <form
                onSubmit={addPayment}
                onChange={() => setFormError("")}
                onInvalidCapture={(e) => {
                  const field = e.target as HTMLInputElement;
                  setFormError(
                    `Check ${field.name || "the highlighted field"}: ${field.validationMessage}`,
                  );
                }}
              >
                <label>
                  {tr("Payment name")}
                  <input
                    name="title"
                    defaultValue={edited?.title}
                    required
                    maxLength={80}
                    placeholder={ui("e.g. Studio rent")}
                    autoFocus
                  />
                </label>
                <label>
                  {tr("Recipient Nimiq address or .nim username")}
                  <input
                    ref={recipientInput}
                    name="recipient"
                    defaultValue={edited?.note?.startsWith("nim-name:") ? edited.note.slice(9) : edited?.recipient}
                    required
                    placeholder={ui("NQ… or paul.nim")}
                    autoComplete="off"
                    onChange={(e) => { setRecipientName(e.target.value); setRecipientLookup(""); }}
                  />
                </label>
                <ScanRecipientQR network="NIM" onRecipient={(recipient) => { if (recipientInput.current) recipientInput.current.value = recipient; setRecipientName(recipient); setRecipientLookup(""); setFormError(""); }} />
                {!directSend && <p className="helper">Names are resolved using the community-run Pigeon registry. Quorail saves the actual wallet address. Confirm the full recipient address in Nimiq Pay.</p>}
                {isNimName(recipientName) && <button type="button" className="button outline" onClick={async () => {
                  setRecipientLookup("Checking name…");
                  try {
                    const response = await fetch(`/api/nim-name?name=${encodeURIComponent(recipientName)}`, { cache: "no-store" });
                    const data = await response.json();
                    setRecipientLookup(response.ok ? `${data.name} → ${data.address}` : data.error || "Name not found.");
                  } catch { setRecipientLookup("Name registry unavailable."); }
                }}>Verify username</button>}
                {recipientLookup && <p className="helper" role="status">{recipientLookup}</p>}
                <div className="form-grid">
                  <label>
                    {tr("Amount in NIM")}
                    <input
                      name="amount"
                      defaultValue={
                        edited ? String(edited.amount / LUNA) : undefined
                      }
                      inputMode="decimal"
                      required
                      placeholder={ui("0.00")}
                    />
                  </label>
                  <label>
                    {tr("Fee in NIM")}
                    <input
                      name="fee"
                      inputMode="decimal"
                      required
                      defaultValue={edited ? String(edited.fee / LUNA) : "0"}
                    />
                  </label>
                </div>
                {!directSend && <>
                <div className="form-grid">
                  <label>
                    {tr("Due date")}
                    <input
                      name="due"
                      type="date"
                      required
                      defaultValue={edited?.due || dateAfter(1)}
                    />
                  </label>
                  <label>
                    {tr("Priority")}
                    <select
                      name="priority"
                      defaultValue={edited?.priority || "normal"}
                    >
                      <option value="normal">{tr("Normal")}</option>
                      <option value="essential">{tr("Essential")}</option>
                    </select>
                  </label>
                </div>
                <label>
                  {tr("Repeat commitment")}
                  <select
                    name="recurrence"
                    defaultValue={edited?.recurrence || "once"}
                  >
                    <option value="once">{tr("One-time / custom date")}</option>
                    <option value="weekly">{tr("Weekly")}</option>
                    <option value="monthly">{tr("Monthly")}</option>
                  </select>
                </label>
                <p className="helper">
                  {" "}
                  <Localized
                    text={
                      "Each occurrence requires your approval. After confirmation, the next occurrence is added automatically. Edit or remove that next occurrence to change or stop the series."
                    }
                  />{" "}
                </p>
                <p className="helper">
                  {" "}
                  <Localized
                    text={
                      "The explicit fee is included in your forecast and sent to the wallet. Nimiq supports zero-fee payments when the network permits. Adding a payment does not send funds."
                    }
                  />{" "}
                </p>
                </>}
                {formError && (
                  <p className="form-message mobile-form-error" role="alert">
                    <Localized text={formError} />
                  </p>
                )}
                <button className="button dark full" type="submit" disabled={busy || (directSend && (storageError || !provider.current))}>
                  <Localized
                    text={directSend ? ui("Send") : editing ? tr("Save payment") : tr("Add to my plan")}
                  />
                  <Localized text={" "} />
                  <Plus size={17} />
                </button>
              </form>
            ) : (
              <form onSubmit={settings}>
                <label>
                  {tr("Reserve target in NIM")}
                  <input
                    name="reserve"
                    required
                    defaultValue={String(plan.reserve / LUNA)}
                    inputMode="decimal"
                    autoFocus
                  />
                </label>
                <label>
                  {" "}
                  <Localized text={"Planning window"} />{" "}
                  <select name="horizon" defaultValue={plan.horizon}>
                    {[7, 14, 30, 60, 90, 365].map((n) => (
                      <option key={n} value={n}>
                        {n} <Localized text={"days"} />{" "}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="helper">
                  {" "}
                  <Localized
                    text={
                      "Your reserve is a planning target. You can approve a payment below target if your wallet covers the amount and fee."
                    }
                  />{" "}
                </p>
                <button className="button dark full">
                  {tr("Save preferences")} <Check size={17} />
                </button>
                {!demo && (
                  <label>
                    {" "}
                    <Localized
                      text={"Backup password (encrypted imports only)"}
                    />{" "}
                    <input
                      type="password"
                      autoComplete="off"
                      value={importPassword}
                      onChange={(e) => setImportPassword(e.target.value)}
                    />
                    <small>
                      {" "}
                      <Localized
                        text={
                          "Used on this device only. Leave blank for a plain JSON backup."
                        }
                      />{" "}
                    </small>
                  </label>
                )}
                <div className="backup-controls">
                  <button
                    type="button"
                    className="text-link"
                    onClick={() =>
                      downloadPlan(plan, network, address || "example")
                    }
                  >
                    <Download size={16} />
                    {tr("Export backup")}
                  </button>
                  {!demo && (
                    <label className="text-link">
                      {" "}
                      <Localized
                        text={"Import JSON or encrypted backup"}
                      />{" "}
                      <input
                        type="file"
                        accept="application/json"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void importFile(file);
                        }}
                      />
                    </label>
                  )}
                </div>
              </form>
            )}
          </section>
        </div>
      )}
      {payment && impact && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!busy) setSelected(null);
          }}
        >
          <section
            className="modal payment-detail"
            role="dialog"
            aria-modal="true"
            aria-label={ui("Payment impact")}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <span className="eyebrow">
                <Localized
                  text={
                    payment.status === "confirmed"
                      ? "Payment receipt"
                      : "BEFORE YOUR NEXT MOVE"
                  }
                />
              </span>
              <button
                className="icon-button"
                disabled={busy}
                aria-label={ui("Close payment")}
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
            </div>
            {payment.status === "confirmed" ? (
              <PaymentReceipt payment={payment} network={network} />
            ) : (
              <>
                <h2>{payment.title}</h2>
                {payment.recurrence && (
                  <p className="helper">
                    {" "}
                    <Localized text={"Repeats"} />{" "}
                    <Localized text={payment.recurrence} />
                    <Localized text={". Due"} /> {payment.due}
                    <Localized text={". No automatic wallet debit."} />{" "}
                  </p>
                )}
                <p className="recipient">
                  <Localized text={"To"} /> {payment.note?.startsWith("nim-name:") ? `${payment.note.slice(9)} (${payment.recipient})` : payment.recipient}
                </p>
                <div className="impact-total">
                  {nim(payment.amount)}{" "}
                  <small>
                    <Localized text={"NIM"} />
                  </small>
                </div>
                {payment.status === "planned" && (
                  <>
                    <ReserveIndicator
                      available={impact.available}
                      reserve={plan.reserve}
                      known={balance !== null}
                    />
                    <label className="reserve-adjust">
                      {" "}
                      <Localized text={"Adjust reserve target (NIM)"} />{" "}
                      <input
                        key={selected}
                        inputMode="decimal"
                        defaultValue={String(plan.reserve / LUNA)}
                        onChange={(e) => {
                          try {
                            const reserve = parseNim(e.target.value);
                            update({ ...planRef.current, reserve });
                            setReserveInvalid(false);
                            setMessage("");
                          } catch {
                            setReserveInvalid(true);
                            // Keep validation next to the reserve field.
                          }
                        }}
                      />
                    </label>
                    {reserveInvalid && <p role="alert">{ui("Enter a non-negative reserve with at most 5 decimals.")}</p>}
                    <p className="helper">
                      {" "}
                      <Localized
                        text={
                          "Reserve changes save immediately. Your forecast includes"
                        }
                      />
                      <Localized text={" "} />
                      {plan.horizon}{" "}
                      <Localized
                        text={"days and future recurring occurrences."}
                      />{" "}
                    </p>
                  </>
                )}
                {payment.status === "planned" && (
                  <div className="impact-lines">
                    <div>
                      <span>{tr("Current account balance")}</span>
                      <b>
                        <Localized
                          text={
                            balance === null
                              ? "Unavailable"
                              : nim(balance) + " NIM"
                          }
                        />
                      </b>
                    </div>
                    <div>
                      <span>
                        <Localized text={"This payment + fee"} />
                      </span>
                      <b>
                        {nim(impact.cost)} <Localized text={"NIM"} />
                      </b>
                    </div>
                    <div>
                      <span>
                        <Localized text={"Other commitments in"} />{" "}
                        {plan.horizon} <Localized text={"days"} />
                      </span>
                      <b>
                        {nim(impact.obligations)} <Localized text={"NIM"} />
                      </b>
                    </div>
                    <div>
                      <span>
                        <Localized text={"Balance after this payment"} />
                      </span>
                      <b>
                        {nim(impact.after)} <Localized text={"NIM"} /><ApproxAmount amount={impact.after} signed />
                      </b>
                    </div>
                    <div>
                      <span>
                        <Localized text={"Reserve target"} />
                      </span>
                      <b>
                        {nim(plan.reserve)} <Localized text={"NIM"} />
                      </b>
                    </div>
                    <div
                      className={
                        impact.available < 0
                          ? "impact-result negative"
                          : "impact-result"
                      }
                    >
                      <span>
                        <Localized text={"Room left after this move"} />
                      </span>
                      <b>
                        {nim(impact.available)} <Localized text={"NIM"} /><ApproxAmount amount={balance === null ? null : impact.available} signed />
                      </b>
                    </div>
                  </div>
                )}
              </>
            )}
            {message && (
              <p className="form-message" role="status">
                <Localized text={message} />
              </p>
            )}
            {payment.status === "planned" ? (
              <>
                {impact.shortfall > 0 ? (
                  <div className="notice warning">
                    <AlertTriangle size={18} />
                    <span>
                      {" "}
                      <Localized text={"This payment crosses your target by"} />
                      <Localized text={" "} />
                      {nim(impact.shortfall)}{" "}
                      <Localized
                        text={"NIM. Your reserve is a planning target."}
                      />{" "}
                    </span>
                  </div>
                ) : (
                  <p className="helper">
                    {" "}
                    <Localized
                      text={
                        "Your recorded commitments and reserve target remain covered at this balance."
                      }
                    />{" "}
                  </p>
                )}
                {!demo && (
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={ack}
                      onChange={(e) => setAck(e.target.checked)}
                    />{" "}
                    <Localized
                      text={
                        "I will verify the recipient, amount and sending account in Nimiq Pay. The wallet chooses the actual signer."
                      }
                    />{" "}
                  </label>
                )}
                <p className="payment-readiness" role="status">
                  <Localized
                    text={
                      demo
                        ? "Example mode does not send funds."
                        : busy
                          ? "A wallet request is in progress. Return to Quorail after approving or cancelling. Do not submit again while its result is unknown."
                          : balance === null
                            ? "Payment paused: refresh your wallet balance first."
                            : storageError
                              ? "Payment paused: local storage needs recovery."
                              : unresolved
                                ? "Payment paused: resolve the earlier attempt in Activity first."
                                : reserveInvalid
                                  ? "Payment paused: enter a valid reserve target."
                                  : !canFundPayment(balance, impact.cost)
                                    ? "Insufficient NIM for the payment and fee."
                                    : !ack
                                      ? "Before paying, tick the account confirmation above."
                                      : "Ready for your approval in Nimiq Pay. Nothing is sent until you approve."
                    }
                  />
                </p>
                {balance === null && !demo && (
                  <button
                    className="button outline"
                    disabled={busy}
                    onClick={refresh}
                  >
                    {tr("Retry balance")}
                  </button>
                )}
                <button
                  className="button dark full"
                  onClick={payment.id.startsWith("request:") ? () => {setSelected(null);setTab("Payments");setPaymentAsset("NIM");} : () => send()}
                  disabled={
                    demo ||
                    busy ||
                    (!payment.id.startsWith("request:") && (!ack || !canFundPayment(balance, impact.cost))) ||
                    reserveInvalid ||
                    balance === null ||
                    !!unresolved ||
                    storageError
                  }
                >
                  <Localized
                    text={
                      demo
                        ? "Example only. No funds move."
                        : busy
                          ? "Waiting for wallet…"
                          : payment.id.startsWith("request:") ? "Open payment inbox" : tr("Pay with Nimiq Pay")
                    }
                  />
                  <ArrowUpRight size={17} />
                </button>
                <button
                  className="text-link delete-link"
                  disabled={busy || payment.id.startsWith("request:")}
                  onClick={() => {
                    setEditing(payment.id);
                    setSelected(null);
                    setModal("add");
                  }}
                >
                  {tr("Edit payment details")}
                </button>
                <button
                  className="text-link delete-link"
                  disabled={busy}
                  onClick={() => remove(payment)}
                >
                  <Trash2 size={14} />{" "}
                  <Localized text={"Remove planned payment"} />{" "}
                </button>
              </>
            ) : (
              <>
                <p className="helper">
                  {" "}
                  <Localized text={"Receipt status:"} />{" "}
                  <Localized text={payment.status} />
                  <Localized
                    text={
                      ". Attempted payments remain in your records. Do not resend an uncertain transaction."
                    }
                  />{" "}
                </p>
                {payment.hash ? (
                  <div className="row wrap">
                    <a
                      className="text-link"
                      target="_blank"
                      rel="noreferrer"
                      href={explorerUrl(network, payment.hash)}
                    >
                      {" "}
                      <Localized text={"Inspect on explorer"} />{" "}
                      <ArrowUpRight size={16} />
                    </a>
                    <button
                      className="button outline"
                      disabled={busy}
                      onClick={() => checkReceipt(payment, payment.hash, true)}
                    >
                      {" "}
                      <Localized
                        text={
                          payment.status === "confirmed"
                            ? "Recheck confirmation"
                            : "Check receipt"
                        }
                      />{" "}
                    </button>
                  </div>
                ) : (
                  <>
                    <label>
                      {" "}
                      <Localized
                        text={"Recover transaction from wallet history"}
                      />{" "}
                      <input
                        placeholder={ui("64-character transaction hash")}
                        value={recovery}
                        onChange={(e) => setRecovery(e.target.value.trim())}
                      />
                    </label>
                    <button
                      className="button dark full"
                      disabled={busy || recovery.length !== 64}
                      onClick={() => checkReceipt(payment, recovery)}
                    >
                      {" "}
                      <Localized text={"Verify recovered transaction"} />{" "}
                    </button>
                  </>
                )}
              </>
            )}
            <DecisionAid
              key={payment.id}
              plan={plan}
              payment={payment}
              balance={balance}
            />
            {payment.status === "planned" && (
              <SharePlan
                plan={plan}
                address={address}
                network={network}
                payment={payment}
                demo={demo}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
