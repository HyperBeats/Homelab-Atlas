'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Link2,
  Lock,
  LogOut,
  Maximize2,
  Minus,
  Move,
  Network,
  Plus,
  Router,
  Save,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Unlink,
  Upload,
  User,
  Wifi,
  X,
} from 'lucide-react';
import {
  createTranslator,
  DEFAULT_LANGUAGE,
  detectBrowserLanguage,
  LANGUAGES,
} from '@/lib/i18n';

const NODE_WIDTH = 240;
const NODE_HEIGHT = 104;
const LANG_STORAGE_KEY = 'homelab_map_language';

const TYPE_META = {
  HOST: {
    label: 'HOST',
    color: '#2563eb',
    badgeClass: 'bg-[#2563eb]/20 text-[#60a5fa] border-[#2563eb]/50',
    Icon: Server,
  },
  VM: {
    label: 'VM',
    color: '#0ea5e9',
    badgeClass: 'bg-[#0ea5e9]/20 text-[#38bdf8] border-[#0ea5e9]/50',
    Icon: Box,
  },
  LXC: {
    label: 'LXC',
    color: '#f97316',
    badgeClass: 'bg-[#f97316]/20 text-[#fb923c] border-[#f97316]/50',
    Icon: Layers,
  },
  ROUTER: {
    label: 'ROUTER',
    color: '#10b981',
    badgeClass: 'bg-[#10b981]/20 text-[#34d399] border-[#10b981]/50',
    Icon: Router,
  },
  STORAGE: {
    label: 'STORAGE',
    color: '#8b5cf6',
    badgeClass: 'bg-[#8b5cf6]/20 text-[#a78bfa] border-[#8b5cf6]/50',
    Icon: HardDrive,
  },
  SERVICE: {
    label: 'SERVICE',
    color: '#64748b',
    badgeClass: 'bg-[#64748b]/25 text-[#cbd5e1] border-[#64748b]/50',
    Icon: Wifi,
  },
};

const NODE_TYPE_LIST = Object.keys(TYPE_META);
const PRESET_LINK_LABELS = ['VLAN 10', 'VLAN 20', 'LAN', 'DMZ', 'MGMT', 'WAN'];

function generateClientId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Computes a smooth cubic Bézier path and exact midpoint between two node rectangles.
 */
function computeBezierEdge(sourceNode, targetNode) {
  const sCx = sourceNode.x + NODE_WIDTH / 2;
  const sCy = sourceNode.y + NODE_HEIGHT / 2;
  const tCx = targetNode.x + NODE_WIDTH / 2;
  const tCy = targetNode.y + NODE_HEIGHT / 2;

  const dx = tCx - sCx;
  const dy = tCy - sCy;

  let x1, y1, x2, y2, cx1, cy1, cx2, cy2;

  if (Math.abs(dx) >= Math.abs(dy)) {
    const rightToLeft = dx >= 0;
    x1 = rightToLeft ? sourceNode.x + NODE_WIDTH : sourceNode.x;
    y1 = sCy;
    x2 = rightToLeft ? targetNode.x : targetNode.x + NODE_WIDTH;
    y2 = tCy;

    const offset = Math.max(60, Math.min(200, Math.abs(x2 - x1) * 0.45));
    cx1 = rightToLeft ? x1 + offset : x1 - offset;
    cy1 = y1;
    cx2 = rightToLeft ? x2 - offset : x2 + offset;
    cy2 = y2;
  } else {
    const topToBottom = dy >= 0;
    x1 = sCx;
    y1 = topToBottom ? sourceNode.y + NODE_HEIGHT : sourceNode.y;
    x2 = tCx;
    y2 = topToBottom ? targetNode.y : targetNode.y + NODE_HEIGHT;

    const offset = Math.max(55, Math.min(180, Math.abs(y2 - y1) * 0.45));
    cx1 = x1;
    cy1 = topToBottom ? y1 + offset : y1 - offset;
    cx2 = x2;
    cy2 = topToBottom ? y2 - offset : y2 + offset;
  }

  const midX = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
  const midY = 0.125 * y1 + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y2;

  const path = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
  return { path, midX, midY, x1, y1, x2, y2 };
}

export default function HomelabCanvas() {
  // Language state (persisted in SQLite + localStorage)
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE);
  const [needsLanguageStep, setNeedsLanguageStep] = useState(false);
  const [savingLanguage, setSavingLanguage] = useState(false);

  const t = useMemo(() => createTranslator(language), [language]);

  // Authentication state
  const [authState, setAuthState] = useState({
    checking: true,
    authenticated: false,
    needsSetup: false,
    username: null,
    passwordManagedByEnv: false,
  });
  const [authUsername, setAuthUsername] = useState('admin');
  const [authPassword, setAuthPassword] = useState('');
  const [authPasswordConfirm, setAuthPasswordConfirm] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Change password modal state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');
  const [showPwdFields, setShowPwdFields] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSubmitting, setPwdSubmitting] = useState(false);

  // Graph data
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fatalError, setFatalError] = useState('');
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Selection & Inspector
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [draftNode, setDraftNode] = useState(null);
  const [visibleSecrets, setVisibleSecrets] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [saveStatus, setSaveStatus] = useState('idle');
  const [confirmDeleteNode, setConfirmDeleteNode] = useState(false);

  // Link mode
  const [linkMode, setLinkMode] = useState(false);
  const [linkSourceId, setLinkSourceId] = useState(null);
  const [newLinkLabel, setNewLinkLabel] = useState('VLAN 10');
  const [editingEdgeLabel, setEditingEdgeLabel] = useState('');

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  // Viewport (pan & zoom)
  const [viewport, setViewport] = useState({ x: 40, y: 24, zoom: 1 });

  // Toast feedback
  const [toast, setToast] = useState(null);

  // Refs
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragStateRef = useRef(null);
  const panStateRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const nodesRef = useRef(nodes);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  // Keep <html lang="..."> and localStorage synced with active language
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  const showToast = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const persistLanguageChoice = useCallback(
    async (nextLang, { silent = false } = {}) => {
      setLanguage(nextLang);
      setSavingLanguage(true);
      try {
        const res = await fetch('/api/settings/language', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: nextLang }),
        });
        if (!res.ok && res.status !== 401) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || 'Language save error');
        }
        if (!silent) {
          const meta = LANGUAGES.find((l) => l.code === nextLang);
          const nextT = createTranslator(nextLang);
          showToast(nextT('toastLangSaved', { lang: meta?.native || nextLang }), 'success');
        }
      } catch (err) {
        if (!silent) showToast(err.message, 'error');
      } finally {
        setSavingLanguage(false);
      }
    },
    [showToast]
  );

  const lockSession = useCallback((message) => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setDraftNode(null);
    setVisibleSecrets({});
    setLinkMode(false);
    setLinkSourceId(null);
    setShowGuideModal(false);
    setShowPasswordModal(false);
    setPwdCurrent('');
    setPwdNew('');
    setPwdConfirm('');
    setPwdError('');
    setAuthPassword('');
    setAuthPasswordConfirm('');
    setAuthState((prev) => ({
      ...prev,
      checking: false,
      authenticated: false,
      username: null,
    }));
    if (message) setAuthError(message);
  }, []);

  // Load map from API (authenticated)
  const fetchMap = useCallback(async () => {
    setLoading(true);
    setFatalError('');
    try {
      const res = await fetch('/api/map', { cache: 'no-store' });
      const data = await res.json();
      if (res.status === 401) {
        lockSession(t('sessionExpired'));
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || 'Error loading topology.');
      }
      setNodes(Array.isArray(data.nodes) ? data.nodes : []);
      setEdges(Array.isArray(data.edges) ? data.edges : []);
    } catch (err) {
      setFatalError(err.message || 'Server connection error.');
    } finally {
      setLoading(false);
    }
  }, [lockSession, t]);

  // Check authentication & stored language status on mount
  const checkAuthStatus = useCallback(async () => {
    setAuthState((prev) => ({ ...prev, checking: true }));
    setFatalError('');
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to check authentication status.');
      }

      if (data.language) {
        setLanguage(data.language);
        setNeedsLanguageStep(false);
      } else {
        // First time: pre-select browser language & show language step before account creation
        let initialLang = detectBrowserLanguage();
        try {
          const cached = window.localStorage.getItem(LANG_STORAGE_KEY);
          if (cached && LANGUAGES.some((l) => l.code === cached)) {
            initialLang = cached;
          }
        } catch {
          // ignore
        }
        setLanguage(initialLang);
        setNeedsLanguageStep(!!data.needsSetup);
      }

      setAuthState({
        checking: false,
        authenticated: !!data.authenticated,
        needsSetup: !!data.needsSetup,
        username: data.username || null,
        passwordManagedByEnv: !!data.passwordManagedByEnv,
      });

      if (data.authenticated) {
        await fetchMap();
      }
    } catch (err) {
      setAuthState((prev) => ({ ...prev, checking: false, authenticated: false }));
      setFatalError(err.message || 'Server connection error.');
    }
  }, [fetchMap]);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  const handleConfirmInitialLanguage = async () => {
    await persistLanguageChoice(language, { silent: true });
    setNeedsLanguageStep(false);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (authState.needsSetup && authPassword !== authPasswordConfirm) {
      setAuthError(t('passwordMismatch'));
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authState.needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const payload = authState.needsSetup
        ? { username: authUsername.trim(), password: authPassword, language }
        : { username: authUsername.trim(), password: authPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Authentication failed.');
      }

      setAuthPassword('');
      setAuthPasswordConfirm('');
      setNeedsLanguageStep(false);
      setAuthState((prev) => ({
        ...prev,
        checking: false,
        authenticated: true,
        needsSetup: false,
        username: data.username,
      }));
      await fetchMap();
    } catch (err) {
      setAuthError(err.message || 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // always clear local state even if network call fails
    }
    lockSession('');
  };

  const openPasswordModal = () => {
    setPwdCurrent('');
    setPwdNew('');
    setPwdConfirm('');
    setPwdError('');
    setShowPwdFields(false);
    setShowPasswordModal(true);
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwdError('');

    if (pwdNew !== pwdConfirm) {
      setPwdError(t('passwordMismatch'));
      return;
    }

    setPwdSubmitting(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: pwdCurrent,
          newPassword: pwdNew,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && !pwdCurrent) {
          lockSession(t('sessionExpired'));
          return;
        }
        throw new Error(data?.error || 'Password update failed.');
      }

      setShowPasswordModal(false);
      setPwdCurrent('');
      setPwdNew('');
      setPwdConfirm('');
      showToast(t('toastPasswordUpdated'), 'success');
    } catch (err) {
      setPwdError(err.message || 'Password update failed.');
    } finally {
      setPwdSubmitting(false);
    }
  };

  // Synchronize inspector draft whenever selected node changes
  useEffect(() => {
    if (!selectedNodeId) {
      setDraftNode(null);
      setConfirmDeleteNode(false);
      return;
    }
    const found = nodesRef.current.find((n) => n.id === selectedNodeId);
    if (found) {
      setDraftNode((prev) =>
        prev && prev.id === found.id ? prev : JSON.parse(JSON.stringify(found))
      );
      setConfirmDeleteNode(false);
      setSaveStatus('idle');
    }
  }, [selectedNodeId]);

  // Attach non-passive wheel listener for smooth zoom without browser warnings
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
      setViewport((prev) => {
        const nextZoom = Math.min(1.8, Math.max(0.45, Number((prev.zoom * zoomFactor).toFixed(3))));
        const pointerX = e.clientX - rect.left;
        const pointerY = e.clientY - rect.top;
        const worldX = (pointerX - prev.x) / prev.zoom;
        const worldY = (pointerY - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: Math.round(pointerX - worldX * nextZoom),
          y: Math.round(pointerY - worldY * nextZoom),
        };
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [authState.authenticated]);

  // Sync selected edge label for inline editor
  useEffect(() => {
    if (!selectedEdgeId) {
      setEditingEdgeLabel('');
      return;
    }
    const edge = edges.find((e) => e.id === selectedEdgeId);
    if (edge) {
      setEditingEdgeLabel(edge.label || 'LAN');
    } else {
      setSelectedEdgeId(null);
    }
  }, [selectedEdgeId, edges]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showPasswordModal) {
          setShowPasswordModal(false);
        } else if (showGuideModal) {
          setShowGuideModal(false);
        } else if (linkMode) {
          setLinkMode(false);
          setLinkSourceId(null);
        } else if (selectedEdgeId) {
          setSelectedEdgeId(null);
        } else if (selectedNodeId) {
          setSelectedNodeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPasswordModal, showGuideModal, linkMode, selectedEdgeId, selectedNodeId]);

  // Persist a node via POST /api/nodes
  const persistNode = useCallback(
    async (nodePayload, { silent = false } = {}) => {
      setSaveStatus('saving');
      try {
        const liveNode = nodesRef.current.find((n) => n.id === nodePayload.id);
        const body = {
          ...nodePayload,
          x: liveNode ? liveNode.x : nodePayload.x,
          y: liveNode ? liveNode.y : nodePayload.y,
        };

        const res = await fetch('/api/nodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          lockSession(t('sessionExpired'));
          return null;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Save error.');

        setNodes((prev) => {
          const exists = prev.some((n) => n.id === data.node.id);
          return exists
            ? prev.map((n) => (n.id === data.node.id ? data.node : n))
            : [...prev, data.node];
        });
        setSaveStatus('saved');
        if (!silent) showToast(t('toastNodeSaved', { name: data.node.name }), 'success');
        return data.node;
      } catch (err) {
        setSaveStatus('error');
        showToast(err.message, 'error');
        return null;
      }
    },
    [lockSession, showToast, t]
  );

  // Schedule debounced auto-save when editing in inspector
  const updateDraftAndScheduleSave = useCallback(
    (updater) => {
      setDraftNode((prev) => {
        if (!prev) return prev;
        const next = typeof updater === 'function' ? updater(prev) : updater;

        setNodes((all) =>
          all.map((n) =>
            n.id === next.id
              ? {
                  ...n,
                  name: next.name,
                  type: next.type,
                  ip: next.ip,
                  vlan: next.vlan,
                  notes: next.notes,
                  credentials: next.credentials,
                }
              : n
          )
        );

        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        setSaveStatus('saving');
        autoSaveTimerRef.current = setTimeout(() => {
          persistNode(next, { silent: true });
        }, 450);

        return next;
      });
    },
    [persistNode]
  );

  // Add new Machine / VM
  const handleAddNode = async () => {
    setShowGuideModal(false);
    const rect = canvasRef.current?.getBoundingClientRect();
    const centerX = rect ? (rect.width / 2 - viewport.x) / viewport.zoom - NODE_WIDTH / 2 : 300;
    const centerY = rect ? (rect.height / 2 - viewport.y) / viewport.zoom - NODE_HEIGHT / 2 : 220;
    const jitter = ((nodes.length % 5) - 2) * 26;

    const newNode = {
      id: generateClientId('node'),
      name: t('newNodeDefaultName', { n: nodes.length + 1 }),
      type: nodes.length === 0 ? 'HOST' : 'VM',
      ip: `10.0.10.${Math.min(250, 10 + nodes.length)}`,
      vlan: 'VLAN 10',
      x: Math.round(centerX + jitter),
      y: Math.round(centerY + jitter),
      notes: '',
      credentials: [],
    };

    const saved = await persistNode(newNode, { silent: true });
    if (saved) {
      setSelectedEdgeId(null);
      setSelectedNodeId(saved.id);
      setDraftNode(JSON.parse(JSON.stringify(saved)));
      showToast(t('toastNodeAdded', { name: saved.name }), 'success');
    }
  };

  // Delete node
  const handleDeleteNode = async (id) => {
    if (!confirmDeleteNode) {
      setConfirmDeleteNode(true);
      return;
    }
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    try {
      const res = await fetch(`/api/nodes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        lockSession(t('sessionExpired'));
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Delete failed.');

      setNodes((prev) => prev.filter((n) => n.id !== id));
      setEdges((prev) => prev.filter((e) => e.source !== id && e.target !== id));
      setSelectedNodeId(null);
      setDraftNode(null);
      setConfirmDeleteNode(false);
      showToast(t('toastNodeDeleted'), 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Create or update edge between two nodes
  const handleCreateOrUpdateEdge = useCallback(
    async ({ id, source, target, label }) => {
      try {
        const res = await fetch('/api/edges', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, source, target, label }),
        });
        if (res.status === 401) {
          lockSession(t('sessionExpired'));
          return null;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Unable to save link.');

        setEdges((prev) => {
          const exists = prev.some((e) => e.id === data.edge.id);
          return exists
            ? prev.map((e) => (e.id === data.edge.id ? data.edge : e))
            : [...prev, data.edge];
        });
        showToast(t('toastEdgeSaved', { label: data.edge.label }), 'success');
        return data.edge;
      } catch (err) {
        showToast(err.message, 'error');
        return null;
      }
    },
    [lockSession, showToast, t]
  );

  const handleDeleteEdge = async (edgeId) => {
    try {
      const res = await fetch(`/api/edges/${encodeURIComponent(edgeId)}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        lockSession(t('sessionExpired'));
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Unable to delete link.');

      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
      setSelectedEdgeId(null);
      showToast(t('toastEdgeDeleted'), 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Handle node click (select OR link mode)
  const handleNodeInteraction = useCallback(
    async (nodeId) => {
      if (linkMode) {
        if (!linkSourceId) {
          setLinkSourceId(nodeId);
          return;
        }
        if (linkSourceId === nodeId) {
          setLinkSourceId(null);
          return;
        }
        await handleCreateOrUpdateEdge({
          source: linkSourceId,
          target: nodeId,
          label: newLinkLabel.trim() || 'LAN',
        });
        setLinkSourceId(null);
        setLinkMode(false);
        return;
      }

      setSelectedEdgeId(null);
      setSelectedNodeId(nodeId);
    },
    [linkMode, linkSourceId, newLinkLabel, handleCreateOrUpdateEdge]
  );

  // Pointer drag for Node cards
  const handleNodePointerDown = (e, node) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      nodeId: node.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: node.x,
      originY: node.y,
      moved: false,
      lastX: node.x,
      lastY: node.y,
    };
  };

  const handleNodePointerMove = (e) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dxScreen = e.clientX - drag.startClientX;
    const dyScreen = e.clientY - drag.startClientY;

    if (!drag.moved && Math.hypot(dxScreen, dyScreen) < 4) {
      return;
    }

    drag.moved = true;
    const nextX = Math.round(drag.originX + dxScreen / viewport.zoom);
    const nextY = Math.round(drag.originY + dyScreen / viewport.zoom);
    drag.lastX = nextX;
    drag.lastY = nextY;

    setNodes((prev) =>
      prev.map((n) => (n.id === drag.nodeId ? { ...n, x: nextX, y: nextY } : n))
    );
  };

  const handleNodePointerUp = async (e) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!drag.moved) {
      await handleNodeInteraction(drag.nodeId);
      return;
    }

    try {
      const res = await fetch(`/api/nodes/${encodeURIComponent(drag.nodeId)}/position`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ x: drag.lastX, y: drag.lastY }),
      });
      if (res.status === 401) {
        lockSession(t('sessionExpired'));
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Unable to save position.');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Canvas background panning & click-to-deselect
  const handleCanvasPointerDown = (e) => {
    if (e.button !== 0) return;
    if (e.target !== canvasRef.current && e.target.dataset?.canvasBg !== 'true') return;

    e.currentTarget.setPointerCapture(e.pointerId);
    panStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: viewport.x,
      originY: viewport.y,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;

    const dx = e.clientX - pan.startClientX;
    const dy = e.clientY - pan.startClientY;
    if (!pan.moved && Math.hypot(dx, dy) < 4) return;

    pan.moved = true;
    setViewport((prev) => ({
      ...prev,
      x: Math.round(pan.originX + dx),
      y: Math.round(pan.originY + dy),
    }));
  };

  const handleCanvasPointerUp = (e) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    panStateRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!pan.moved) {
      setSelectedEdgeId(null);
      if (linkMode) {
        setLinkSourceId(null);
      }
    }
  };

  const resetViewport = () => setViewport({ x: 40, y: 24, zoom: 1 });

  // Export JSON
  const handleExport = async () => {
    try {
      const res = await fetch('/api/export', { cache: 'no-store' });
      if (res.status === 401) {
        lockSession(t('sessionExpired'));
        return;
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'Export failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `homelab-map-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(t('toastExportDone'), 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Import JSON
  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      if (res.status === 401) {
        lockSession(t('sessionExpired'));
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Import failed.');

      setNodes(data.nodes || []);
      setEdges(data.edges || []);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setDraftNode(null);
      setShowGuideModal(false);
      showToast(
        t('toastImportDone', {
          nodes: data.nodes?.length || 0,
          edges: data.edges?.length || 0,
        }),
        'success'
      );
    } catch (err) {
      showToast(err.message || t('toastInvalidJson'), 'error');
    }
  };

  // Copy credential secret to clipboard
  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text || '');
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      showToast(t('toastCopyFailed'), 'error');
    }
  };

  // Credential list mutations in inspector
  const handleAddCredential = () => {
    updateDraftAndScheduleSave((prev) => ({
      ...prev,
      credentials: [
        ...(prev.credentials || []),
        { id: generateClientId('cred'), username: '', secret: '' },
      ],
    }));
  };

  const handleUpdateCredential = (credId, field, value) => {
    updateDraftAndScheduleSave((prev) => ({
      ...prev,
      credentials: (prev.credentials || []).map((c) =>
        c.id === credId ? { ...c, [field]: value } : c
      ),
    }));
  };

  const handleRemoveCredential = (credId) => {
    updateDraftAndScheduleSave((prev) => ({
      ...prev,
      credentials: (prev.credentials || []).filter((c) => c.id !== credId),
    }));
  };

  // Search filtering / highlighting
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const matchingNodeIds = useMemo(() => {
    if (!trimmedSearch) return null;
    const matched = new Set();
    for (const node of nodes) {
      const haystack = `${node.name} ${node.ip} ${node.vlan} ${node.type} ${node.notes}`.toLowerCase();
      if (haystack.includes(trimmedSearch)) {
        matched.add(node.id);
      }
    }
    return matched;
  }, [nodes, trimmedSearch]);

  const nodeById = useMemo(() => {
    const map = new Map();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const renderedEdges = useMemo(() => {
    return edges
      .map((edge) => {
        const src = nodeById.get(edge.source);
        const tgt = nodeById.get(edge.target);
        if (!src || !tgt) return null;
        return {
          ...edge,
          geom: computeBezierEdge(src, tgt),
        };
      })
      .filter(Boolean);
  }, [edges, nodeById]);

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  const linkSourceNode = linkSourceId ? nodeById.get(linkSourceId) : null;

  const renderTutorialCard = (isModal = false) => (
    <div
      className={`w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0f172a]/95 p-6 shadow-2xl shadow-black/60 backdrop-blur-md sm:p-7 ${
        isModal ? 'relative' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
            <BookOpen className="h-3 w-3" />
            {t('tutorialBadge')}
          </span>
          <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-100">
            {t('tutorialTitle')}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-400">
            {t('tutorialSubtitle')}
          </p>
        </div>
        {isModal && (
          <button
            type="button"
            onClick={() => setShowGuideModal(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label={t('tutorialClose')}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-[#38bdf8]">
            <Plus className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold text-slate-100">{t('tutorialStep1Title')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{t('tutorialStep1Desc')}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <Move className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold text-slate-100">{t('tutorialStep2Title')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{t('tutorialStep2Desc')}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <Link2 className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold text-slate-100">{t('tutorialStep3Title')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{t('tutorialStep3Desc')}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
            <KeyRound className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold text-slate-100">{t('tutorialStep4Title')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{t('tutorialStep4Desc')}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleAddNode}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-950/50 transition hover:from-sky-400 hover:to-indigo-500 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>{t('tutorialCtaPrimary')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:text-sm"
          >
            <Upload className="h-4 w-4 text-slate-400" />
            <span>{t('tutorialCtaImport')}</span>
          </button>
        </div>

        {isModal && (
          <button
            type="button"
            onClick={() => setShowGuideModal(false)}
            className="rounded-lg px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            {t('tutorialClose')}
          </button>
        )}
      </div>
    </div>
  );

  // 1. CHECKING SESSION SCREEN
  if (authState.checking) {
    return (
      <div className="homelab-dot-grid flex h-screen w-screen items-center justify-center bg-[#0b1120] text-slate-200">
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0f172a]/95 px-5 py-3.5 text-sm shadow-2xl">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#38bdf8] border-t-transparent" />
          <span>{t('checkingSession')}</span>
        </div>
      </div>
    );
  }

  // 2. FATAL CONFIG ERROR (e.g. missing HOMELAB_MASTER_KEY)
  if (!authState.authenticated && fatalError) {
    return (
      <div className="homelab-dot-grid flex h-screen w-screen items-center justify-center bg-[#0b1120] p-6">
        <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#0f172a] p-6 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-semibold text-rose-200">{t('fatalTitle')}</h2>
              <p className="text-sm leading-relaxed text-slate-300">{fatalError}</p>
              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-sky-300">
                HOMELAB_MASTER_KEY=&quot;une-cle-secrete-d-au-moins-16-caracteres&quot; npm start
              </pre>
              <button
                type="button"
                onClick={checkAuthStatus}
                className="mt-2 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                {t('retry')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. FIRST-RUN LANGUAGE SELECTION (STEP 1 / 2 — BEFORE ACCOUNT CREATION)
  if (!authState.authenticated && authState.needsSetup && needsLanguageStep) {
    return (
      <div className="homelab-dot-grid relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#0b1120] p-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.12),transparent_60%)]" />

        <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0f172a]/95 p-7 shadow-2xl shadow-black/60 backdrop-blur-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-0.5 text-[11px] font-semibold text-sky-300">
              <Globe className="h-3 w-3" />
              {t('langStepBadge')}
            </span>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 shadow-[0_0_24px_rgba(56,189,248,0.22)]">
              <Network className="h-6 w-6 text-[#38bdf8]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100">
              {t('langStepTitle')}
            </h1>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
              {t('langStepSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {LANGUAGES.map((lang) => {
              const selected = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
                    selected
                      ? 'border-[#38bdf8] bg-sky-500/15 text-white ring-2 ring-[#38bdf8]/35'
                      : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-600 hover:bg-slate-800/80'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{lang.native}</div>
                    <div className="font-mono text-[10px] text-slate-400">{lang.short}</div>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#38bdf8]" />}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={savingLanguage}
            onClick={handleConfirmInitialLanguage}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-950/50 transition hover:from-sky-400 hover:to-indigo-500 disabled:opacity-60"
          >
            <span>{t('langStepContinue')}</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t('localBadge')}
            </span>
            <span className="font-mono text-slate-400">AES-256-GCM • HttpOnly</span>
          </div>
        </div>
      </div>
    );
  }

  // 4. ACCOUNT SETUP (STEP 2 / 2) OR LOGIN SCREEN
  if (!authState.authenticated) {
    return (
      <div className="homelab-dot-grid relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#0b1120] p-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.12),transparent_60%)]" />

        <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-[#0f172a]/95 p-7 shadow-2xl shadow-black/60 backdrop-blur-md">
          {/* Top-right compact language switcher */}
          <div className="mb-3 flex items-center justify-between">
            {authState.needsSetup ? (
              <button
                type="button"
                onClick={() => setNeedsLanguageStep(true)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-sky-300"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>{t('changeLangBack')}</span>
              </button>
            ) : (
              <span />
            )}

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1">
              <Globe className="h-3.5 w-3.5 text-[#38bdf8]" />
              <select
                aria-label={t('languageLabel')}
                value={language}
                onChange={(e) => {
                  const next = e.target.value;
                  if (authState.needsSetup) {
                    persistLanguageChoice(next, { silent: true });
                  } else {
                    setLanguage(next);
                  }
                }}
                className="bg-transparent text-xs font-medium text-slate-200 outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-slate-900 text-slate-100">
                    {l.native}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Logo header */}
          <div className="mb-6 flex flex-col items-center text-center">
            {authState.needsSetup && (
              <span className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                {t('setupStepBadge')}
              </span>
            )}
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 shadow-[0_0_24px_rgba(56,189,248,0.22)]">
              <Network className="h-6 w-6 text-[#38bdf8]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100">{t('appName')}</h1>
            <p className="mt-1 text-xs text-slate-400">
              {authState.needsSetup ? t('setupSubtitle') : t('loginSubtitle')}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t('usernameLabel')}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                  placeholder="admin"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {t('passwordLabel')} {authState.needsSetup && t('passwordMinHint')}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type={showAuthPassword ? 'text' : 'password'}
                  required
                  minLength={authState.needsSetup ? 8 : 1}
                  autoComplete={authState.needsSetup ? 'new-password' : 'current-password'}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2.5 pl-9 pr-10 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200"
                  tabIndex={-1}
                >
                  {showAuthPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {authState.needsSetup && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  {t('passwordConfirmLabel')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={authPasswordConfirm}
                    onChange={(e) => setAuthPasswordConfirm(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                    placeholder="••••••••••••"
                  />
                </div>
              </div>
            )}

            {authError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-950/50 transition hover:from-sky-400 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {authSubmitting
                  ? t('verifying')
                  : authState.needsSetup
                  ? t('createAccountBtn')
                  : t('unlockBtn')}
              </span>
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-slate-800/80 pt-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t('localBadge')}
            </span>
            <span className="font-mono text-slate-400">AES-256-GCM • HttpOnly</span>
          </div>
        </div>
      </div>
    );
  }

  // 5. MAIN AUTHENTICATED WORKSPACE
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b1120] text-slate-100">
      {/* FIXED TOPBAR */}
      <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0f172a]/95 px-4 backdrop-blur-md">
        {/* Left: Brand & Primary Actions */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2.5 pr-1">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/10 shadow-[0_0_16px_rgba(56,189,248,0.18)]">
              <Network className="h-5 w-5 text-[#38bdf8]" />
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-bold tracking-tight text-slate-100 sm:text-base">
                {t('appName')}
              </h1>
              <p className="hidden text-[11px] text-slate-400 md:block">{t('appSubtitle')}</p>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          <button
            type="button"
            onClick={handleAddNode}
            disabled={!!fatalError}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-sky-950/50 transition hover:from-sky-400 hover:to-indigo-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>{t('addMachine')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLinkMode((prev) => !prev);
              setLinkSourceId(null);
              setSelectedEdgeId(null);
            }}
            disabled={!!fatalError}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition sm:text-sm ${
              linkMode
                ? 'border-[#38bdf8] bg-sky-500/20 text-sky-200 shadow-[0_0_14px_rgba(56,189,248,0.28)]'
                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <Link2 className="h-4 w-4 text-[#38bdf8]" />
            <span>{t('connectBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={!!fatalError}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50 lg:inline-flex"
            title={t('exportTitle')}
          >
            <Download className="h-4 w-4 text-slate-400" />
            <span>{t('exportJson')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!!fatalError}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-50 lg:inline-flex"
            title={t('importTitle')}
          >
            <Upload className="h-4 w-4 text-slate-400" />
            <span>{t('importBtn')}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {/* Right: Search + Guide + Language Switcher + Status + Logout */}
        <div className="flex items-center gap-2">
          <div className="relative w-40 sm:w-56 xl:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full rounded-lg border border-slate-700/90 bg-slate-900/90 py-1.5 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40 sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                aria-label={t('clearSearch')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-[#38bdf8]/60 hover:text-sky-300 md:inline-flex"
            title={t('guideTitle')}
          >
            <BookOpen className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span>{t('guideBtn')}</span>
          </button>

          {/* Persistent Language Switcher */}
          <div
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1.5"
            title={t('languageLabel')}
          >
            <Globe className="h-3.5 w-3.5 text-[#38bdf8]" />
            <select
              aria-label={t('languageLabel')}
              value={language}
              onChange={(e) => persistLanguageChoice(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-200 outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-slate-900 text-slate-100">
                  {l.short} — {l.native}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 2xl:flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span>{t('localBadge')}</span>
          </div>

          <button
            type="button"
            onClick={openPasswordModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-[#38bdf8]/60 hover:text-sky-300"
            title={t('changePasswordTitle')}
          >
            <KeyRound className="h-3.5 w-3.5 text-[#38bdf8]" />
            <span className="hidden lg:inline">{t('changePasswordBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
            title={t('logoutTitle', { user: authState.username || 'admin' })}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{authState.username || t('quit')}</span>
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* INTERACTIVE GRAPH CANVAS */}
        <main
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          className="homelab-dot-grid relative flex-1 select-none overflow-hidden"
          style={{
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            backgroundSize: `${Math.max(12, Math.round(24 * viewport.zoom))}px ${Math.max(
              12,
              Math.round(24 * viewport.zoom)
            )}px`,
            cursor: linkMode ? 'crosshair' : 'grab',
          }}
        >
          <div
            data-canvas-bg="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.06),transparent_60%)]"
          />

          {/* Link mode banner */}
          {linkMode && (
            <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2.5 rounded-xl border border-[#38bdf8]/50 bg-[#0f172a]/95 px-4 py-2.5 text-xs shadow-xl shadow-sky-950/50 backdrop-blur-md">
              <Link2 className="h-4 w-4 text-[#38bdf8]" />
              <span className="font-medium text-slate-100">
                {linkSourceNode
                  ? t('linkModeSource', { name: linkSourceNode.name })
                  : t('linkModePrompt')}
              </span>
              <div className="flex items-center gap-1.5 border-l border-slate-700 pl-2.5">
                <span className="text-slate-400">{t('linkLabel')}</span>
                <input
                  type="text"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs text-sky-300 outline-none focus:border-[#38bdf8]"
                  placeholder="VLAN 10"
                />
                <div className="hidden items-center gap-1 md:flex">
                  {['VLAN 10', 'VLAN 20', 'LAN'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewLinkLabel(preset)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                        newLinkLabel === preset
                          ? 'bg-sky-500/25 text-sky-300'
                          : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLinkMode(false);
                  setLinkSourceId(null);
                }}
                className="ml-1 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                title={t('exitLinkMode')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Search match banner */}
          {matchingNodeIds && (
            <div className="absolute left-4 top-4 z-20 flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0f172a]/90 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
              <Search className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span>
                {t('searchResults', { count: matchingNodeIds.size, total: nodes.length })}
              </span>
            </div>
          )}

          {/* Loading state */}
          {loading && !fatalError && (
            <div className="absolute inset-0 z-20 flex items-center justify-center">
              <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0f172a]/90 px-4 py-3 text-sm text-slate-300 shadow-lg">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#38bdf8] border-t-transparent" />
                <span>{t('loadingMap')}</span>
              </div>
            </div>
          )}

          {/* EMPTY-STATE QUICK-START TUTORIAL (shown automatically when DB has 0 nodes) */}
          {!loading && !fatalError && nodes.length === 0 && (
            <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto p-6">
              {renderTutorialCard(false)}
            </div>
          )}

          {/* RE-OPENABLE GUIDE MODAL */}
          {showGuideModal && nodes.length > 0 && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#0b1120]/75 p-6 backdrop-blur-sm"
              onClick={() => setShowGuideModal(false)}
            >
              <div onClick={(e) => e.stopPropagation()}>{renderTutorialCard(true)}</div>
            </div>
          )}

          {/* CHANGE PASSWORD MODAL */}
          {showPasswordModal && (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#0b1120]/80 p-4 backdrop-blur-sm"
              onClick={() => setShowPasswordModal(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0f172a] p-6 shadow-2xl shadow-black/70"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-[#38bdf8]">
                      <KeyRound className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-100">
                        {t('changePasswordTitle')}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {t('changePasswordSubtitle', { user: authState.username || 'admin' })}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
                    aria-label={t('cancelBtn')}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {authState.passwordManagedByEnv ? (
                  <div className="mt-5 space-y-4">
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                      {t('passwordEnvManagedHint')}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setShowPasswordModal(false)}
                        className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        {t('cancelBtn')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleChangePasswordSubmit} className="mt-5 space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {t('currentPasswordLabel')}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type={showPwdFields ? 'text' : 'password'}
                          required
                          autoFocus
                          autoComplete="current-password"
                          value={pwdCurrent}
                          onChange={(e) => setPwdCurrent(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-10 text-sm text-slate-100 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                          placeholder="••••••••••••"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwdFields((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200"
                          tabIndex={-1}
                        >
                          {showPwdFields ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {t('newPasswordLabel')} {t('passwordMinHint')}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type={showPwdFields ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={pwdNew}
                          onChange={(e) => setPwdNew(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-slate-100 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                          placeholder="••••••••••••"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        {t('confirmNewPasswordLabel')}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type={showPwdFields ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={pwdConfirm}
                          onChange={(e) => setPwdConfirm(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-slate-100 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                          placeholder="••••••••••••"
                        />
                      </div>
                    </div>

                    {pwdError && (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                        {pwdError}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowPasswordModal(false)}
                        className="rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                      >
                        {t('cancelBtn')}
                      </button>
                      <button
                        type="submit"
                        disabled={pwdSubmitting}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md transition hover:from-sky-400 hover:to-indigo-500 disabled:opacity-60"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>
                          {pwdSubmitting ? t('updatingPassword') : t('updatePasswordBtn')}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* TRANSFORMED GRAPH LAYER */}
          <div
            data-canvas-bg="true"
            className="absolute left-0 top-0 h-full w-full origin-top-left"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            }}
          >
            {/* SVG BÉZIER CONNECTIONS */}
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width="1"
              height="1"
            >
              <defs>
                <linearGradient id="homelab-edge-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <filter id="edge-glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {renderedEdges.map((edge) => {
                const isSelected = edge.id === selectedEdgeId;
                const isDimmed =
                  matchingNodeIds &&
                  !matchingNodeIds.has(edge.source) &&
                  !matchingNodeIds.has(edge.target);

                return (
                  <g
                    key={edge.id}
                    className="pointer-events-auto cursor-pointer"
                    style={{ opacity: isDimmed ? 0.2 : 1 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(edge.id);
                    }}
                  >
                    <path d={edge.geom.path} fill="none" stroke="transparent" strokeWidth={16} />
                    <path
                      d={edge.geom.path}
                      fill="none"
                      stroke={isSelected ? '#38bdf8' : 'url(#homelab-edge-grad)'}
                      strokeWidth={isSelected ? 3.2 : 2.2}
                      strokeOpacity={isSelected ? 0.95 : 0.78}
                      filter={isSelected ? 'url(#edge-glow)' : undefined}
                    />
                    <circle cx={edge.geom.x1} cy={edge.geom.y1} r={3.5} fill="#38bdf8" />
                    <circle cx={edge.geom.x2} cy={edge.geom.y2} r={3.5} fill="#38bdf8" />
                  </g>
                );
              })}
            </svg>

            {/* EDGE MIDPOINT BADGES */}
            {renderedEdges.map((edge) => {
              const isSelected = edge.id === selectedEdgeId;
              const isDimmed =
                matchingNodeIds &&
                !matchingNodeIds.has(edge.source) &&
                !matchingNodeIds.has(edge.target);

              return (
                <button
                  key={`label-${edge.id}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedEdgeId(edge.id);
                  }}
                  style={{
                    left: `${edge.geom.midX}px`,
                    top: `${edge.geom.midY}px`,
                    opacity: isDimmed ? 0.2 : 1,
                  }}
                  className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium shadow-md transition ${
                    isSelected
                      ? 'border-[#38bdf8] bg-sky-950 text-sky-200 ring-2 ring-sky-400/40'
                      : 'border-sky-500/35 bg-[#0f172a]/95 text-sky-300 hover:border-[#38bdf8] hover:text-white'
                  }`}
                  title={t('editEdgeTooltip')}
                >
                  {edge.label || 'LAN'}
                </button>
              );
            })}

            {/* NODE CARDS */}
            {nodes.map((node) => {
              const meta = TYPE_META[node.type] || TYPE_META.VM;
              const TypeIcon = meta.Icon;
              const isSelected = node.id === selectedNodeId;
              const isLinkSource = node.id === linkSourceId;
              const isMatched = !matchingNodeIds || matchingNodeIds.has(node.id);
              const credCount = node.credentials?.length || 0;

              return (
                <div
                  key={node.id}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  onPointerMove={handleNodePointerMove}
                  onPointerUp={handleNodePointerUp}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${NODE_WIDTH}px`,
                    minHeight: `${NODE_HEIGHT}px`,
                  }}
                  className={`group absolute z-10 flex flex-col justify-between rounded-xl border bg-[#1e293b]/95 p-3.5 shadow-lg shadow-black/40 backdrop-blur-sm transition-shadow ${
                    isLinkSource
                      ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_24px_rgba(16,185,129,0.28)]'
                      : isSelected
                      ? 'border-[#38bdf8] ring-2 ring-[#38bdf8]/40 shadow-[0_0_26px_rgba(56,189,248,0.24)]'
                      : matchingNodeIds && isMatched
                      ? 'border-[#38bdf8]/80 ring-2 ring-[#38bdf8]/30'
                      : 'border-[#334155] hover:border-slate-500'
                  } ${isMatched ? 'opacity-100' : 'opacity-25'} ${
                    linkMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                  }`}
                >
                  {/* Visual side connection ports */}
                  <span className="pointer-events-none absolute -left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-slate-600 bg-slate-900 transition group-hover:border-[#38bdf8] group-hover:bg-[#38bdf8]" />
                  <span className="pointer-events-none absolute -right-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-slate-600 bg-slate-900 transition group-hover:border-[#38bdf8] group-hover:bg-[#38bdf8]" />

                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider ${meta.badgeClass}`}
                    >
                      <TypeIcon className="h-3 w-3" />
                      {meta.label}
                    </span>

                    <div className="flex items-center gap-2">
                      {credCount > 0 && (
                        <span
                          className="inline-flex items-center gap-1 rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-300"
                          title={t('encryptedCredsTooltip', { count: credCount })}
                        >
                          <KeyRound className="h-2.5 w-2.5 text-amber-400" />
                          {credCount}
                        </span>
                      )}
                      <span
                        className="flex items-center gap-1 text-[10px] font-medium text-emerald-400"
                        title={t('activeStatus')}
                      >
                        <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="mt-2.5">
                    <div className="truncate text-sm font-bold text-slate-100">{node.name}</div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs text-slate-400">
                        {node.ip || t('ipUndefined')}
                      </span>
                      {node.vlan && (
                        <span className="shrink-0 rounded border border-slate-700 bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          {node.vlan}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* SELECTED EDGE FLOATING EDITOR */}
          {selectedEdge && (
            <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-[#38bdf8]/40 bg-[#0f172a]/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
              <span className="text-xs font-medium text-slate-300">
                {t('edgePrefix')}{' '}
                <strong className="text-sky-300">
                  {nodeById.get(selectedEdge.source)?.name || selectedEdge.source}
                </strong>{' '}
                ↔{' '}
                <strong className="text-sky-300">
                  {nodeById.get(selectedEdge.target)?.name || selectedEdge.target}
                </strong>
              </span>
              <input
                type="text"
                value={editingEdgeLabel}
                onChange={(e) => setEditingEdgeLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateOrUpdateEdge({
                      id: selectedEdge.id,
                      source: selectedEdge.source,
                      target: selectedEdge.target,
                      label: editingEdgeLabel.trim() || 'LAN',
                    });
                  }
                }}
                className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-sky-200 outline-none focus:border-[#38bdf8]"
                placeholder="VLAN 10"
              />
              <div className="hidden items-center gap-1 sm:flex">
                {PRESET_LINK_LABELS.slice(0, 3).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEditingEdgeLabel(preset)}
                    className="rounded bg-slate-800 px-1.5 py-1 text-[10px] text-slate-300 hover:bg-slate-700"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCreateOrUpdateEdge({
                    id: selectedEdge.id,
                    source: selectedEdge.source,
                    target: selectedEdge.target,
                    label: editingEdgeLabel.trim() || 'LAN',
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{t('validate')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteEdge(selectedEdge.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                title={t('deleteEdgeTitle')}
              >
                <Unlink className="h-3.5 w-3.5" />
                <span>{t('delete')}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedEdgeId(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* ZOOM & NAVIGATION CONTROLS (Bottom-Left) */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0f172a]/90 p-1 shadow-lg backdrop-blur">
            <button
              type="button"
              onClick={() =>
                setViewport((v) => ({
                  ...v,
                  zoom: Math.max(0.45, Number((v.zoom - 0.1).toFixed(2))),
                }))
              }
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              title={t('zoomOut')}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[44px] text-center font-mono text-[11px] text-slate-400">
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setViewport((v) => ({
                  ...v,
                  zoom: Math.min(1.8, Number((v.zoom + 0.1).toFixed(2))),
                }))
              }
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              title={t('zoomIn')}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-slate-800" />
            <button
              type="button"
              onClick={resetViewport}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              title={t('resetView')}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Mobile Export/Import shortcuts */}
          <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={handleExport}
              className="rounded-lg border border-slate-700 bg-[#0f172a]/90 p-2 text-slate-300 hover:text-white"
              title={t('exportJson')}
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-slate-700 bg-[#0f172a]/90 p-2 text-slate-300 hover:text-white"
              title={t('importBtn')}
            >
              <Upload className="h-4 w-4" />
            </button>
          </div>
        </main>

        {/* RIGHT COLLAPSIBLE INSPECTOR PANEL */}
        <aside
          className={`z-20 flex h-full shrink-0 flex-col border-l border-slate-800 bg-[#0f172a]/98 shadow-2xl transition-all duration-200 ${
            draftNode ? 'w-full sm:w-[390px]' : 'w-0 overflow-hidden border-l-0'
          }`}
        >
          {draftNode && (
            <>
              {/* Inspector Header */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-sm font-bold text-slate-100">
                      {t('nodeSheetPrefix')}{' '}
                      <span className="text-[#38bdf8]">{draftNode.name || t('unnamed')}</span>
                    </h2>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                    <Lock className="h-3 w-3 text-emerald-400" />
                    <span>{t('encryptedHint')}</span>
                    {saveStatus === 'saving' && (
                      <span className="text-sky-400">• {t('saving')}</span>
                    )}
                    {saveStatus === 'saved' && (
                      <span className="text-emerald-400">• {t('saved')}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
                  aria-label={t('closeSheet')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Inspector Form Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      {t('fieldName')}
                    </label>
                    <input
                      type="text"
                      value={draftNode.name}
                      onChange={(e) =>
                        updateDraftAndScheduleSave((prev) => ({ ...prev, name: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-[#38bdf8] focus:ring-1 focus:ring-[#38bdf8]/40"
                      placeholder={t('fieldNamePlaceholder')}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-400">
                        {t('fieldType')}
                      </label>
                      <select
                        value={draftNode.type}
                        onChange={(e) =>
                          updateDraftAndScheduleSave((prev) => ({ ...prev, type: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-[#38bdf8]"
                      >
                        {NODE_TYPE_LIST.map((typeKey) => (
                          <option key={typeKey} value={typeKey}>
                            {TYPE_META[typeKey].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-400">
                        {t('fieldVlan')}
                      </label>
                      <input
                        type="text"
                        value={draftNode.vlan}
                        onChange={(e) =>
                          updateDraftAndScheduleSave((prev) => ({ ...prev, vlan: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 font-mono text-sm text-slate-100 outline-none transition focus:border-[#38bdf8]"
                        placeholder="VLAN 10"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      {t('fieldIp')}
                    </label>
                    <input
                      type="text"
                      value={draftNode.ip}
                      onChange={(e) =>
                        updateDraftAndScheduleSave((prev) => ({ ...prev, ip: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 font-mono text-sm text-slate-100 outline-none transition focus:border-[#38bdf8]"
                      placeholder="10.0.10.10"
                    />
                  </div>
                </div>

                {/* Users / Logins Section */}
                <div className="space-y-3 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-[#38bdf8]" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        {t('usersLoginsTitle')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCredential}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t('addLoginBtn')}</span>
                    </button>
                  </div>

                  {(!draftNode.credentials || draftNode.credentials.length === 0) && (
                    <div className="rounded-lg border border-dashed border-slate-700/80 bg-slate-900/50 px-3 py-4 text-center text-xs text-slate-500">
                      {t('noCredsYet')}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {(draftNode.credentials || []).map((cred) => {
                      const isVisible = !!visibleSecrets[cred.id];
                      const isCopied = copiedId === cred.id;

                      return (
                        <div
                          key={cred.id}
                          className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={cred.username}
                              onChange={(e) =>
                                handleUpdateCredential(cred.id, 'username', e.target.value)
                              }
                              placeholder={t('credUserPlaceholder')}
                              className="flex-1 rounded-md border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#38bdf8]"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveCredential(cred.id)}
                              className="rounded-md p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                              title={t('deleteCredTitle')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type={isVisible ? 'text' : 'password'}
                              value={cred.secret}
                              onChange={(e) =>
                                handleUpdateCredential(cred.id, 'secret', e.target.value)
                              }
                              placeholder="••••••••"
                              className="flex-1 rounded-md border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#38bdf8]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleSecrets((prev) => ({
                                  ...prev,
                                  [cred.id]: !prev[cred.id],
                                }))
                              }
                              className="rounded-md border border-slate-700/80 bg-slate-800/80 p-1.5 text-slate-300 transition hover:border-slate-600 hover:text-white"
                              title={isVisible ? t('hideSecret') : t('showSecret')}
                            >
                              {isVisible ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(cred.id, cred.secret)}
                              className={`rounded-md border p-1.5 transition ${
                                isCopied
                                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                                  : 'border-slate-700/80 bg-slate-800/80 text-slate-300 hover:border-slate-600 hover:text-white'
                              }`}
                              title={t('copySecret')}
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Notes Section */}
                <div className="space-y-2 border-t border-slate-800 pt-4">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    {t('notesLabel')}
                  </label>
                  <textarea
                    rows={5}
                    value={draftNode.notes}
                    onChange={(e) =>
                      updateDraftAndScheduleSave((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder={t('notesPlaceholder')}
                    className="w-full resize-y rounded-lg border border-slate-700 bg-slate-900/90 p-3 font-mono text-xs leading-relaxed text-slate-200 placeholder-slate-500 outline-none transition focus:border-[#38bdf8]"
                  />
                </div>
              </div>

              {/* Inspector Footer */}
              <div className="space-y-2 border-t border-slate-800 bg-[#0b1120]/70 px-5 py-4">
                <button
                  type="button"
                  onClick={() => {
                    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
                    persistNode(draftNode);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t('saveNowBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteNode(draftNode.id)}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    confirmDeleteNode
                      ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {confirmDeleteNode ? t('confirmDeleteNodeBtn') : t('deleteNodeBtn')}
                  </span>
                </button>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl backdrop-blur-md ${
            toast.type === 'error'
              ? 'border-rose-500/50 bg-rose-950/90 text-rose-200'
              : toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
              : 'border-sky-500/40 bg-[#0f172a]/95 text-sky-200'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
