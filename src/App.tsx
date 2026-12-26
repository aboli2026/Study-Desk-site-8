import { useState, useEffect, useCallback, useMemo } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  ActiveTab,
  EyeComfortSettings,
  NoteItem,
  PerformanceSettings,
  DEFAULT_PERFORMANCE_SETTINGS,
  StudyFile,
  StickyNoteItem,
} from './types';
import { Navigation } from './components/Navigation';
import { NotesView } from './components/NotesView';
import { SettingsView } from './components/SettingsView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ACCENT_CHANGE_EVENT, applyAccentColor, getSavedAccentColor } from './utils/accentColor';
import { APP_TOAST_EVENT, AppToastDetail } from './utils/appToast';
import { getAllStudyFiles, saveFileEditsToStorage } from './utils/fileStorage';

const NOTES_STORAGE_KEY = 'study_workspace_notes';
const EYE_COMFORT_KEY = 'study_eye_comfort_settings';
const PERFORMANCE_KEY = 'study_performance_settings';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('notes');

  // Notes state (same key as Windows Study Desk for backup compatibility)
  const [notes, setNotes] = useState<NoteItem[]>(() => {
    try {
      const saved = localStorage.getItem(NOTES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {}
  }, [notes]);

  // Optional sticky notes metadata from restored Windows Study Desk backups
  const [studyFiles, setStudyFiles] = useState<StudyFile[]>([]);

  const refreshStudyFiles = useCallback(async () => {
    try {
      const files = await getAllStudyFiles({ includeBinary: false });
      setStudyFiles(files);
    } catch {
      setStudyFiles([]);
    }
  }, []);

  useEffect(() => {
    refreshStudyFiles();
  }, [refreshStudyFiles]);

  // Eye comfort settings
  const [eyeComfortSettings, setEyeComfortSettings] = useState<EyeComfortSettings>(() => {
    try {
      const saved = localStorage.getItem(EYE_COMFORT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          colorMode:
            parsed.colorMode === 'yellow' || parsed.colorMode === 'dark-gray'
              ? parsed.colorMode
              : 'normal',
          brightness: Math.min(100, Math.max(30, parsed.brightness ?? 100)),
          warmth: Math.min(100, Math.max(0, parsed.warmth ?? 50)),
        };
      }
    } catch {}
    return {
      brightness: 100,
      colorMode: 'normal',
      warmth: 50,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(EYE_COMFORT_KEY, JSON.stringify(eyeComfortSettings));
    } catch {}
  }, [eyeComfortSettings]);

  // Performance / eco settings
  const [performanceSettings, setPerformanceSettings] = useState<PerformanceSettings>(() => {
    try {
      const saved = localStorage.getItem(PERFORMANCE_KEY);
      if (saved) {
        return { ...DEFAULT_PERFORMANCE_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {}
    return DEFAULT_PERFORMANCE_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(PERFORMANCE_KEY, JSON.stringify(performanceSettings));
    } catch {}
    if (typeof document !== 'undefined') {
      const isLightweight = Boolean(
        performanceSettings.ecoMode || performanceSettings.reduceAnimations
      );
      if (isLightweight) {
        document.documentElement.setAttribute('data-eco-mode', 'true');
        document.documentElement.classList.add('eco-mode');
      } else {
        document.documentElement.removeAttribute('data-eco-mode');
        document.documentElement.classList.remove('eco-mode');
      }
    }
  }, [performanceSettings]);

  // Sync Dark Mode class on <html>
  useEffect(() => {
    const syncDarkMode = () => {
      if (typeof document === 'undefined') return;
      try {
        const isDark = localStorage.getItem('study_dark_mode') === 'true';
        document.documentElement.classList.toggle('dark', isDark);
      } catch {}
    };
    syncDarkMode();
    window.addEventListener('study_dark_mode_changed', syncDarkMode);
    window.addEventListener('storage', syncDarkMode);
    return () => {
      window.removeEventListener('study_dark_mode_changed', syncDarkMode);
      window.removeEventListener('storage', syncDarkMode);
    };
  }, []);

  // Sync Accent Color on <html>
  useEffect(() => {
    const syncAccent = () => {
      applyAccentColor(getSavedAccentColor());
    };
    syncAccent();
    window.addEventListener(ACCENT_CHANGE_EVENT, syncAccent);
    window.addEventListener('storage', syncAccent);
    return () => {
      window.removeEventListener(ACCENT_CHANGE_EVENT, syncAccent);
      window.removeEventListener('storage', syncAccent);
    };
  }, []);

  // Refresh all data after backup restore
  const handleRefreshAllData = useCallback(async () => {
    try {
      const savedNotes = localStorage.getItem(NOTES_STORAGE_KEY);
      if (savedNotes) {
        const parsed = JSON.parse(savedNotes);
        if (Array.isArray(parsed)) setNotes(parsed);
      } else {
        setNotes([]);
      }
    } catch {}
    try {
      const savedEye = localStorage.getItem(EYE_COMFORT_KEY);
      if (savedEye) {
        const parsed = JSON.parse(savedEye);
        setEyeComfortSettings({
          ...parsed,
          colorMode:
            parsed.colorMode === 'yellow' || parsed.colorMode === 'dark-gray'
              ? parsed.colorMode
              : 'normal',
          brightness: Math.min(100, Math.max(30, parsed.brightness ?? 100)),
          warmth: Math.min(100, Math.max(0, parsed.warmth ?? 50)),
        });
      }
    } catch {}
    try {
      const isDark = localStorage.getItem('study_dark_mode') === 'true';
      document.documentElement.classList.toggle('dark', isDark);
    } catch {}
    applyAccentColor(getSavedAccentColor());
    await refreshStudyFiles();
  }, [refreshStudyFiles]);

  useEffect(() => {
    const onRestore = () => {
      handleRefreshAllData();
    };
    window.addEventListener('study_workspace_data_restored', onRestore);
    return () => {
      window.removeEventListener('study_workspace_data_restored', onRestore);
    };
  }, [handleRefreshAllData]);

  // Global toast notifications
  const [appToast, setAppToast] = useState<AppToastDetail | null>(null);
  useEffect(() => {
    let timer: number | undefined;
    const handleToast = (e: Event) => {
      const detail = (e as CustomEvent<AppToastDetail>).detail;
      if (!detail?.message) return;
      setAppToast(detail);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setAppToast(null);
      }, 3800);
    };
    window.addEventListener(APP_TOAST_EVENT, handleToast);
    return () => {
      window.removeEventListener(APP_TOAST_EVENT, handleToast);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // Notes CRUD handlers
  const handleAddNote = useCallback(
    (newNoteData: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const newNote: NoteItem = {
        ...newNoteData,
        id: Date.now().toString(),
        title: newNoteData.title,
        content: newNoteData.content,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotes((prev) => [newNote, ...prev]);
    },
    []
  );

  const handleUpdateNote = useCallback(
    (id: string, title: string, content: string, extra?: Partial<NoteItem>) => {
      const nowIso = new Date().toISOString();
      setNotes((prev) =>
        prev.map((note) =>
          note.id === id ? { ...note, ...extra, title, content, updatedAt: nowIso } : note
        )
      );
    },
    []
  );

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
  }, []);

  // Sticky note handlers (for notes imported from Windows Study Desk backups)
  const handleUpdateStickyNote = useCallback(
    async (fileId: string, stickyNote: StickyNoteItem) => {
      setStudyFiles((prev) =>
        prev.map((file) => {
          if (file.id !== fileId) return file;
          const list = Array.isArray(file.stickyNotes) ? file.stickyNotes : [];
          const updated = list.map((n) => (n.id === stickyNote.id ? stickyNote : n));
          saveFileEditsToStorage(fileId, {
            fileId,
            pageStrokes: file.pageStrokes || {},
            stickyNotes: updated,
            currentPage: file.currentPage || 1,
            pageCount: file.pageCount,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
          return { ...file, stickyNotes: updated };
        })
      );
    },
    []
  );

  const handleDeleteStickyNote = useCallback(async (fileId: string, stickyNoteId: string) => {
    setStudyFiles((prev) =>
      prev.map((file) => {
        if (file.id !== fileId) return file;
        const list = Array.isArray(file.stickyNotes) ? file.stickyNotes : [];
        const updated = list.filter((n) => n.id !== stickyNoteId);
        saveFileEditsToStorage(fileId, {
          fileId,
          pageStrokes: file.pageStrokes || {},
          stickyNotes: updated,
          currentPage: file.currentPage || 1,
          pageCount: file.pageCount,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
        return { ...file, stickyNotes: updated };
      })
    );
  }, []);

  const totalStickyNotesCount = useMemo(
    () => studyFiles.reduce((acc, f) => acc + (f.stickyNotes?.length || 0), 0),
    [studyFiles]
  );

  // Subtle app-wide eye-comfort overlay so warmth & brightness respond immediately in Notes
  const eyeOverlayBrightness = Math.max(0, (100 - eyeComfortSettings.brightness) / 100) * 0.65;
  const eyeOverlayWarmth =
    eyeComfortSettings.colorMode === 'yellow'
      ? Math.max(0.06, ((eyeComfortSettings.warmth ?? 50) / 100) * 0.22)
      : 0;

  return (
    <div
      dir="rtl"
      className="flex flex-col md:flex-row h-[100dvh] w-full max-w-full p-2 sm:p-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] gap-2 sm:gap-3.5 bg-[#f0f1f3] dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 select-none overflow-hidden relative"
    >
      {/* Navigation: Sidebar on Desktop, Floating Capsule on iPhone/Mobile */}
      <Navigation activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Main Workspace Container */}
      <main className="flex-1 min-h-0 overflow-hidden relative flex flex-col bg-white border border-neutral-200/80 rounded-3xl shadow-[0_4px_24px_-6px_rgba(0,0,0,0.06)] dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-100 dark:shadow-[0_12px_32px_-6px_rgba(0,0,0,0.5)]">
        <div
          className={
            activeTab === 'notes'
              ? 'tab-section-rise flex-1 h-full min-h-0 flex flex-col overflow-hidden'
              : 'hidden'
          }
        >
          <NotesView
            notes={notes}
            onAddNote={handleAddNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            studyFiles={studyFiles}
            onUpdateStickyNote={handleUpdateStickyNote}
            onDeleteStickyNote={handleDeleteStickyNote}
          />
        </div>

        <div
          className={
            activeTab === 'settings'
              ? 'tab-section-rise flex-1 h-full min-h-0 flex flex-col overflow-hidden'
              : 'hidden'
          }
        >
          <SettingsView
            eyeComfortSettings={eyeComfortSettings}
            onUpdateEyeComfortSettings={setEyeComfortSettings}
            notesCount={notes.length}
            stickyNotesCount={totalStickyNotesCount}
            studyFilesCount={studyFiles.length}
            onDataRestored={handleRefreshAllData}
            performanceSettings={performanceSettings}
            onUpdatePerformanceSettings={setPerformanceSettings}
          />
        </div>
      </main>

      {/* Non-blocking Eye Comfort Overlay (Brightness / Warmth) */}
      {(eyeOverlayBrightness > 0.01 || eyeOverlayWarmth > 0.01) && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[100] transition-opacity duration-200"
          style={{
            backgroundColor:
              eyeOverlayWarmth > 0
                ? `rgba(255, 198, 110, ${eyeOverlayWarmth.toFixed(3)})`
                : 'transparent',
            boxShadow:
              eyeOverlayBrightness > 0
                ? `inset 0 0 0 100vmax rgba(0, 0, 0, ${eyeOverlayBrightness.toFixed(3)})`
                : 'none',
          }}
        />
      )}

      {/* Non-blocking App-wide Toast */}
      {appToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 inset-x-0 mx-auto z-[120] max-w-md w-[calc(100%-2rem)] pointer-events-auto"
        >
          <div
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-[0_18px_40px_-8px_rgba(0,0,0,0.32)] text-xs font-semibold ${
              appToast.variant === 'error'
                ? 'bg-rose-600 text-white'
                : appToast.variant === 'success'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-neutral-900 text-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {appToast.variant === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : appToast.variant === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <Info className="w-4 h-4 shrink-0" />
              )}
              <span className="leading-relaxed">{appToast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setAppToast(null)}
              aria-label="بستن اعلان"
              className="p-1 rounded-lg hover:bg-white/15 shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
