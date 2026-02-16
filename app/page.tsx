"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Cloud,
  CloudOff,
  Clock,
  Menu,
  CheckCircle,
  Play,
  Pause,
  RotateCcw,
  Zap,
  BarChart,
  Calendar,
  User,
  BrainCircuit,
  AlertTriangle,
  History,
  X,
  ChevronRight
} from "lucide-react";

// --- Firebase Imports (Safe Initialization) ---
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  enableIndexedDbPersistence,
  collection,
  addDoc,
  serverTimestamp
} from "firebase/firestore";

// --- Configuration (SAFE EMPTY STRINGS) ---
const firebaseConfig = {
  apiKey: "", // Fill with your API Key
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// --- Types ---
type TaskStatus = "pending" | "running" | "done" | "delayed";

interface Task {
  id: string;
  time: string;
  title: string;
  duration: number; // minutes
  status: TaskStatus;
  category: "routine" | "work" | "health" | "spiritual" | "unexpected";
  completedAt?: number;
}

interface RoutineDay {
  day: string; // "Segunda", "Terça"...
  tasks: Task[];
}

interface WeeklyRoutines {
  [key: number]: RoutineDay; // 0=Sunday, 1=Monday...
}

// --- Data: Weekly Routines (Strict User Specs) ---
const SHARED_MORNING: Task[] = [
  { id: "wake", time: "04:30", title: "Acordar (Higiene)", duration: 15, status: "pending", category: "routine" },
  { id: "coffee", time: "04:45", title: "Café + Preparo", duration: 15, status: "pending", category: "routine" },
  { id: "meditation", time: "05:00", title: "Meditação", duration: 20, status: "pending", category: "spiritual" },
  { id: "prayer", time: "05:20", title: "Oração", duration: 30, status: "pending", category: "spiritual" },
  { id: "reading", time: "05:50", title: "Leitura (Estudo Bíblico)", duration: 40, status: "pending", category: "spiritual" },
];

const STANDARD_WORK_DAY: Task[] = [
  { id: "study_alianca", time: "07:00", title: "Estudos ALIANÇA", duration: 120, status: "pending", category: "work" },
  { id: "work_t1", time: "09:00", title: "Trabalho T1 (Deep Work)", duration: 105, status: "pending", category: "work" },
  { id: "work_t2", time: "10:45", title: "Trabalho T2", duration: 60, status: "pending", category: "work" },
  { id: "pre_gym", time: "11:45", title: "Saída Academia", duration: 15, status: "pending", category: "health" },
  { id: "gym", time: "12:00", title: "Treino", duration: 90, status: "pending", category: "health" },
  { id: "lunch", time: "13:30", title: "Almoço", duration: 30, status: "pending", category: "routine" },
  { id: "nap", time: "14:00", title: "Cochilo / Descanso", duration: 30, status: "pending", category: "routine" },
  { id: "work_t3", time: "14:30", title: "Trabalho T3", duration: 105, status: "pending", category: "work" },
  { id: "work_t4", time: "16:15", title: "Trabalho T4", duration: 90, status: "pending", category: "work" },
  { id: "wind_down", time: "17:45", title: "Encerrar Dia", duration: 15, status: "pending", category: "routine" },
  { id: "sleep", time: "22:00", title: "Dormir", duration: 480, status: "pending", category: "routine" },
];

const WEEKLY_ROUTINES: WeeklyRoutines = {
  1: { day: "Segunda-feira", tasks: [...SHARED_MORNING, ...STANDARD_WORK_DAY] },
  2: {
    day: "Terça-feira", tasks: [
      { id: "wake_run", time: "04:30", title: "Acordar (Pré-Corrida)", duration: 10, status: "pending", category: "health" },
      { id: "run_am", time: "04:40", title: "Corrida", duration: 40, status: "pending", category: "health" },
      { id: "shower_am", time: "05:20", title: "Banho", duration: 20, status: "pending", category: "routine" },
      { id: "coffee_am", time: "05:40", title: "Café", duration: 20, status: "pending", category: "routine" },
      { id: "meditation_am", time: "06:00", title: "Meditação", duration: 20, status: "pending", category: "spiritual" },
      { id: "prayer_am", time: "06:20", title: "Oração", duration: 30, status: "pending", category: "spiritual" },
      { id: "reading_am", time: "06:50", title: "Leitura", duration: 40, status: "pending", category: "spiritual" },
      { id: "study_am", time: "07:30", title: "Estudos", duration: 90, status: "pending", category: "work" },
      // Reuse T1 onwards from standard day
      ...STANDARD_WORK_DAY.slice(1)
    ]
  },
  3: { day: "Quarta-feira", tasks: [...SHARED_MORNING, ...STANDARD_WORK_DAY] },
  4: {
    day: "Quinta-feira", tasks: [
      ...SHARED_MORNING,
      ...STANDARD_WORK_DAY.slice(0, 9), // Up to Encerrar (17:45 - adjusted below)
      { id: "run_pm", time: "18:00", title: "Corrida Noturna", duration: 60, status: "pending", category: "health" },
      { id: "church_pm", time: "19:00", title: "Culto", duration: 120, status: "pending", category: "spiritual" }
    ]
  },
  5: {
    day: "Sexta-feira", tasks: [
      ...SHARED_MORNING,
      ...STANDARD_WORK_DAY.slice(0, 8), // Up to T3 (ends 16:15)
      { id: "meeting_fri", time: "16:30", title: "Reunião Cliente / Fechamento", duration: 90, status: "pending", category: "work" }
    ]
  },
  6: {
    day: "Sábado", tasks: [
      { id: "wake_sat", time: "06:00", title: "Acordar", duration: 30, status: "pending", category: "routine" },
      { id: "planning_sat", time: "08:00", title: "Manhã Doméstica / Planejamento", duration: 240, status: "pending", category: "routine" },
      { id: "study_sat", time: "14:00", title: "Estudos / Leitura", duration: 180, status: "pending", category: "work" },
      { id: "free_sat", time: "19:00", title: "Noite Livre", duration: 240, status: "pending", category: "routine" }
    ]
  },
  0: {
    day: "Domingo", tasks: [
      { id: "wake_sun", time: "07:00", title: "Acordar", duration: 30, status: "pending", category: "routine" },
      { id: "spiritual_sun", time: "09:00", title: "Manhã Espiritual / EBD", duration: 180, status: "pending", category: "spiritual" },
      { id: "lunch_fam", time: "12:30", title: "Almoço Família", duration: 120, status: "pending", category: "routine" },
      { id: "church_sun", time: "17:00", title: "Culto", duration: 120, status: "pending", category: "spiritual" },
      { id: "plan_sun", time: "20:00", title: "Planejamento Semanal", duration: 60, status: "pending", category: "work" }
    ]
  },
};

// --- Stoic Quotes ---
const STOIC_QUOTES = [
  "A felicidade da sua vida depende da qualidade dos seus pensamentos.",
  "Não espere que o mundo seja como você deseja. Deseje que ele seja como é.",
  "Faça cada coisa na vida como se fosse a última.",
  "O homem conquista o mundo conquistando a si mesmo.",
  "A melhor vingança é não ser como o seu inimigo.",
  "Você tem poder sobre sua mente - não sobre eventos externos.",
  "A disciplina é a liberdade."
];

// --- Helpers ---
const generateId = () => Math.random().toString(36).substr(2, 9);
const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};
const getCurrentDayKey = () => new Date().getDay();

// --- Main Component ---
export default function Home() {
  // State
  const [activeTab, setActiveTab] = useState<"hoje" | "historico">("hoje");
  const [firebaseStatus, setFirebaseStatus] = useState<"connected" | "offline">("offline");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [history, setHistory] = useState<Task[]>([]);
  const [currentDayName, setCurrentDayName] = useState("");

  // Focus Mode State
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [focusSeconds, setFocusSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Imprevistos State
  const [showImprevistoModal, setShowImprevistoModal] = useState(false);
  const [imprevistoTitle, setImprevistoTitle] = useState("");
  const [imprevistoDuration, setImprevistoDuration] = useState(30);

  // Firestore Ref
  const dbRef = useRef<any>(null);

  // --- Initialization ---
  useEffect(() => {
    const dayKey = getCurrentDayKey();
    const dayRoutine = WEEKLY_ROUTINES[dayKey];
    setCurrentDayName(dayRoutine.day);

    const initApp = async () => {
      // CRITICAL: Only init if API Key is valid
      if (typeof window !== 'undefined' && firebaseConfig.apiKey && firebaseConfig.apiKey.length > 5) {
        try {
          const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
          const db = getFirestore(app);
          dbRef.current = db;

          try {
            await enableIndexedDbPersistence(db);
          } catch (err: any) {
            console.log("Persistence suppressed:", err.code);
          }

          setFirebaseStatus("connected");
          // Here you would add Cloud Sync logic (onSnapshot)
        } catch (e) {
          console.warn("Firebase Init Error (Offline Mode Active)");
          setFirebaseStatus("offline");
        }
      } else {
        setFirebaseStatus("offline");
      }

      // Load Tasks Logic
      const storageKey = `tasks_day_${dayKey}_v3`;
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setTasks(JSON.parse(saved));
      } else {
        setTasks(dayRoutine.tasks);
      }

      // Load History
      const hist = localStorage.getItem("task_history_vl");
      if (hist) setHistory(JSON.parse(hist));
    };

    initApp();
  }, []);

  // Persistence Effect
  useEffect(() => {
    if (tasks.length > 0) {
      const dayKey = getCurrentDayKey();
      localStorage.setItem(`tasks_day_${dayKey}_v3`, JSON.stringify(tasks));
    }
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem("task_history_vl", JSON.stringify(history));
  }, [history]);

  // --- Timer Logic ---
  useEffect(() => {
    if (isTimerRunning && focusSeconds > 0) {
      timerRef.current = setTimeout(() => setFocusSeconds(s => s - 1), 1000);
    } else if (focusSeconds === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      // Timer finished without explicit completion
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    }
  }, [isTimerRunning, focusSeconds]);

  // --- Handlers ---
  const startTask = (task: Task) => {
    setActiveTask(task);
    setFocusSeconds(task.duration * 60);
    setIsTimerRunning(true);

    // Update status to running
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: "running" } : t));
  };

  const completeTask = () => {
    if (!activeTask) return;

    const completedTask = { ...activeTask, status: "done" as TaskStatus, completedAt: Date.now() };

    // Update Tasks list
    setTasks(prev => prev.map(t => t.id === activeTask.id ? completedTask : t));

    // Add to History
    setHistory(prev => [completedTask, ...prev]);

    // Save to Firebase (Fire & Forget) if online
    if (firebaseStatus === "connected" && dbRef.current) {
      try {
        addDoc(collection(dbRef.current, "history"), {
          ...completedTask,
          timestamp: serverTimestamp()
        });
      } catch (e) { /* silent fail */ }
    }

    // Reset Focus Mode
    setIsTimerRunning(false);
    setActiveTask(null);
  };

  const cancelFocus = () => {
    setIsTimerRunning(false);
    setActiveTask(null);
    // Revert status to pending if needed, or keep as running/paused
  };

  const handleAddImprevisto = () => {
    if (!imprevistoTitle) return;

    const now = new Date();
    const currentH = now.getHours();
    const currentM = now.getMinutes();
    const currentTotalMin = currentH * 60 + currentM;

    // Helper: Time str "HH:MM" -> minutes
    const toMin = (t: string) => parseInt(t.split(':')[0]) * 60 + parseInt(t.split(':')[1]);
    // Helper: Minutes -> "HH:MM"
    const toStr = (m: number) => {
      const h = Math.floor(m / 60) % 24;
      const min = m % 60;
      return `${h.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
    };

    const newDuration = imprevistoDuration;

    // Create new task
    const newTask: Task = {
      id: generateId(),
      title: `[Imprevisto] ${imprevistoTitle}`,
      time: toStr(currentTotalMin),
      duration: newDuration,
      status: "pending",
      category: "unexpected"
    };

    // Calculate shifts
    const newTasks = tasks.map(t => {
      const tStartKeywords = toMin(t.time);
      if (tStartKeywords >= currentTotalMin) {
        // Shift this task forward
        return { ...t, time: toStr(tStartKeywords + newDuration) };
      }
      return t;
    });

    newTasks.push(newTask);
    newTasks.sort((a, b) => toMin(a.time) - toMin(b.time));

    setTasks(newTasks);
    setShowImprevistoModal(false);
    setImprevistoTitle("");
  };

  return (
    <div className={`min-h-screen bg-zinc-950 text-zinc-100 font-sans flex flex-col ${activeTask ? 'overflow-hidden' : ''}`}>

      {/* --- Top Bar --- */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-zinc-900 bg-zinc-950 sticky top-0 z-30">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            Sistema 8Ts <span className="text-[10px] font-mono text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">v2.1</span>
          </h1>
          <p className="text-xs text-zinc-500 font-medium">{currentDayName} • {firebaseStatus === 'connected' ? 'Online' : 'Modo Local'}</p>
        </div>
        <div className="flex gap-4">
          <button
            onClick={() => setShowImprevistoModal(true)}
            className="p-2 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20"
          >
            <AlertTriangle size={18} />
          </button>
          <div className={`p-2 rounded-full border ${firebaseStatus === 'connected' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' : 'bg-zinc-800 border-zinc-700 text-zinc-500'}`}>
            {firebaseStatus === 'connected' ? <Cloud size={18} /> : <CloudOff size={18} />}
          </div>
        </div>
      </header>

      {/* --- Main Content --- */}
      <main className="flex-1 overflow-y-auto p-4 pb-24">

        {/* Coach Widget */}
        <div className="mb-6 bg-gradient-to-br from-zinc-900 to-zinc-950 border border-zinc-800 p-4 rounded-xl flex gap-4 items-start shadow-sm">
          <div className="p-2.5 bg-indigo-500/10 rounded-lg text-indigo-400">
            <BrainCircuit size={24} />
          </div>
          <div>
            <h3 className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-1">Coach IA</h3>
            <p className="text-sm text-zinc-300 italic">"{STOIC_QUOTES[Math.floor(Math.random() * STOIC_QUOTES.length)]}"</p>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === "hoje" && (
          <div className="space-y-3">
            {tasks.map((task, idx) => (
              <div
                key={task.id}
                className={`group relative flex items-center gap-4 p-4 rounded-xl border transition-all ${task.status === "done"
                    ? "bg-zinc-900/30 border-zinc-900 opacity-60"
                    : task.status === "running"
                      ? "bg-indigo-950/20 border-indigo-500/30 ring-1 ring-indigo-500/20"
                      : "bg-zinc-900 border-zinc-800 hover:border-zinc-700"
                  }`}
              >
                {/* Time Column */}
                <div className="flex flex-col items-center min-w-[3.5rem] relative">
                  <span className={`text-sm font-mono font-bold ${task.status === 'running' ? 'text-indigo-400' : 'text-zinc-500'}`}>{task.time}</span>
                  {idx < tasks.length - 1 && <div className="h-full w-px bg-zinc-800 absolute top-8 bottom-[-2rem] -z-10 group-last:hidden" />}
                </div>

                {/* Content */}
                <div className="flex-1">
                  <h4 className={`font-medium text-base ${task.status === "done" ? "line-through text-zinc-600" : "text-zinc-200"}`}>
                    {task.title}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-zinc-500 bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800 flex items-center gap-1">
                      <Clock size={10} /> {task.duration}m
                    </span>
                    <span className="text-[10px] text-zinc-600 uppercase font-bold tracking-wider">{task.category}</span>
                  </div>
                </div>

                {/* Action Button */}
                {task.status !== 'done' && (
                  <button
                    onClick={() => startTask(task)}
                    className="h-10 w-10 rounded-full bg-zinc-950 border border-zinc-700 text-zinc-400 flex items-center justify-center hover:bg-emerald-500 hover:text-white hover:border-emerald-500 transition-colors"
                  >
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  </button>
                )}
                {task.status === 'done' && <CheckCircle size={20} className="text-emerald-600" />}
              </div>
            ))}
          </div>
        )}

        {activeTab === "historico" && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold uppercase text-zinc-500 tracking-wider">Últimas Conclusões</h2>
            {history.length === 0 ? (
              <p className="text-zinc-600 text-sm text-center py-8">Nenhuma tarefa concluída ainda.</p>
            ) : (
              history.map((h, i) => (
                <div key={i} className="flex justify-between items-center p-3 border-b border-zinc-900">
                  <div>
                    <p className="text-zinc-300 font-medium">{h.title}</p>
                    <p className="text-xs text-zinc-500">{new Date(h.completedAt!).toLocaleString()}</p>
                  </div>
                  <span className="text-emerald-500 text-xs font-bold">+XP</span>
                </div>
              ))
            )}
          </div>
        )}

      </main>

      {/* --- Footer Navigation --- */}
      <nav className="fixed bottom-0 left-0 right-0 bg-zinc-950/80 backdrop-blur border-t border-zinc-900 p-2 flex justify-around pb-6 z-20">
        <button
          onClick={() => setActiveTab('hoje')}
          className={`flex flex-col items-center gap-1 p-2 rounded-lg w-20 ${activeTab === 'hoje' ? 'text-emerald-400 bg-emerald-500/5' : 'text-zinc-500'}`}
        >
          <Calendar size={20} />
          <span className="text-[10px] font-medium">Hoje</span>
        </button>
        <button
          onClick={() => setActiveTab('historico')}
          className={`flex flex-col items-center gap-1 p-2 rounded-lg w-20 ${activeTab === 'historico' ? 'text-emerald-400 bg-emerald-500/5' : 'text-zinc-500'}`}
        >
          <History size={20} />
          <span className="text-[10px] font-medium">Histórico</span>
        </button>
      </nav>

      {/* --- Focus Mode Overlay (Full Screen) --- */}
      {activeTask && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-6 animate-in fade-in duration-300">
          {/* Header */}
          <div className="absolute top-0 left-0 right-0 p-6 flex justify-between items-start">
            <div className="text-left">
              <p className="text-zinc-500 text-xs uppercase tracking-[0.2em] mb-1">Foco Total</p>
              <h2 className="text-2xl font-bold text-white max-w-[200px] leading-tight">{activeTask.title}</h2>
            </div>
            <button onClick={cancelFocus} className="p-3 bg-zinc-900 rounded-full text-zinc-500 hover:text-white">
              <X size={24} />
            </button>
          </div>

          {/* Timer Circle */}
          <div className="relative mb-12">
            <div className={`absolute inset-0 bg-indigo-500 blur-[120px] rounded-full transition-opacity duration-1000 ${isTimerRunning ? 'opacity-30' : 'opacity-10'}`} />
            <div className="relative z-10 flex flex-col items-center">
              <span className="text-[7rem] font-bold font-mono tracking-tighter text-white tabular-nums leading-none">
                {formatTime(focusSeconds)}
              </span>
              <span className="text-zinc-500 text-sm mt-2 font-mono">
                {Math.round((activeTask.duration * 60 - focusSeconds) / (activeTask.duration * 60) * 100)}% CONCLUÍDO
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-8 z-10">
            <button
              onClick={() => setIsTimerRunning(!isTimerRunning)}
              className="h-24 w-24 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-xl shadow-indigo-500/20"
            >
              {isTimerRunning ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
            </button>
          </div>

          {/* Complete Button */}
          <button
            onClick={completeTask}
            className="absolute bottom-12 left-6 right-6 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors shadow-lg shadow-emerald-900/40"
          >
            <CheckCircle size={20} />
            Concluir Bloco
          </button>
        </div>
      )}

      {/* --- Imprevisto Modal --- */}
      {showImprevistoModal && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in zoom-in-95 duration-200">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-sm rounded-[2rem] p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-3 bg-red-500/10 rounded-xl text-red-500">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Adicionar Imprevisto</h3>
                <p className="text-xs text-zinc-500">Isso ajustará sua agenda automaticamente.</p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold text-zinc-500 uppercase mb-2 block">Título</label>
                <input
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-white focus:border-red-500 outline-none transition-colors"
                  autoFocus
                  placeholder="Ex: Emergência Médica"
                  value={imprevistoTitle}
                  onChange={e => setImprevistoTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-500 uppercase mb-2 block">Duração</label>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 30, 45, 60].map(m => (
                    <button
                      key={m}
                      onClick={() => setImprevistoDuration(m)}
                      className={`py-3 rounded-lg text-sm font-bold border transition-all ${imprevistoDuration === m ? 'bg-red-500 text-white border-red-500' : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'}`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-8">
              <button
                onClick={() => setShowImprevistoModal(false)}
                className="flex-1 py-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 font-medium hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                onClick={handleAddImprevisto}
                className="flex-1 py-3.5 rounded-xl bg-white text-black font-bold hover:bg-zinc-200"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
