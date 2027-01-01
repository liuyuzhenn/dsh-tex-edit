import * as React from 'react'
import { bridgePost } from './texBridge.js'
import { computeUnifiedDiff, filterReviewFiles, formatChangeLocation } from './reviewDiff.js'

const { useEffect, useMemo, useRef, useState } = React

function DiffLines({ file, diff, expanded, onToggleGap, t }) {
  return (
    <>
      {diff.rows.map((row, index) => {
        if (row.k !== 'gap') {
          return (
            <div className={`dsh-texedit-diff-line ${row.k}`} key={`row-${index}`}>
              <span className="dsh-texedit-diff-no">{row.l ?? ''}</span>
              <span className="dsh-texedit-diff-no">{row.r ?? ''}</span>
              <span className="dsh-texedit-diff-mark">{row.k === 'add' ? '+' : row.k === 'del' ? '−' : ''}</span>
              <span className="dsh-texedit-diff-text">{row.t.length > 0 ? row.t : ' '}</span>
            </div>
          )
        }
        const gapKey = `${file.path}:${row.id}`
        if (expanded.has(gapKey)) {
          return row.lines.map((line, lineIndex) => (
            <div className="dsh-texedit-diff-line ctx" key={`${gapKey}-${lineIndex}`}>
              <span className="dsh-texedit-diff-no">{line.l ?? ''}</span>
              <span className="dsh-texedit-diff-no">{line.r ?? ''}</span>
              <span className="dsh-texedit-diff-mark" />
              <span className="dsh-texedit-diff-text">{line.t.length > 0 ? line.t : ' '}</span>
            </div>
          ))
        }
        return (
          <button type="button" className="dsh-texedit-diff-gap" key={gapKey} onClick={() => onToggleGap(gapKey)}>
            <span>{t('reviewUnchanged', { count: row.lines.length })}</span>
          </button>
        )
      })}
    </>
  )
}

/** Pending AI change set attached to one annotation card. */
export function ReviewBox({ annotation, projectDir, t, onDecision, busy }) {
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(() => new Set())
  const [editing, setEditing] = useState(false)
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const dialogRef = useRef(null)

  useEffect(() => {
    setReview(null)
    setLoading(false)
    setError('')
    setOpen(false)
    setExpanded(new Set())
    setEditing(false)
    setDrafts({})
    setSaving(false)
    setSaveError('')
  }, [annotation.reviewId, annotation.status, annotation.reviewDecision, projectDir])

  useEffect(() => {
    if (!open || !annotation.reviewId || review !== null) return undefined
    if (annotation.status !== 'review') return undefined
    let alive = true
    setLoading(true)
    setError('')
    void bridgePost('/review-get', { projectDir, id: annotation.reviewId })
      .then(result => { if (alive) setReview(result.review) })
      .catch(reason => { if (alive) setError(String(reason?.message ?? reason)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [open, annotation.reviewId, annotation.status, projectDir, review])

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog === null) return
    if (open) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [open, annotation.reviewId])

  const summaries = useMemo(() => (Array.isArray(annotation.changes) ? annotation.changes : [])
    .filter(item => item !== null && typeof item === 'object' && typeof item.summary === 'string' && item.summary.trim().length > 0),
  [annotation.changes])
  const files = useMemo(() => filterReviewFiles(review?.files, annotation, projectDir)
    .map(file => ({ file, diff: computeUnifiedDiff(file.before, file.after, { context: 2 }) }))
    .filter(entry => entry.diff.hasChanges), [review, annotation, projectDir])
  const editableFiles = useMemo(() => files.map(entry => entry.file).filter(file => file.after !== null), [files])

  if (!annotation.reviewId) return null
  const toggleGap = (gapKey) => {
    setExpanded(previous => {
      const next = new Set(previous)
      if (next.has(gapKey)) next.delete(gapKey)
      else next.add(gapKey)
      return next
    })
  }
  const submit = (decision) => {
    void onDecision(annotation.id, decision)
  }
  const startEditing = () => {
    setDrafts(Object.fromEntries(editableFiles.map(file => [file.path, file.after ?? ''])))
    setSaveError('')
    setEditing(true)
  }
  const cancelEditing = () => {
    if (saving) return
    setEditing(false)
    setDrafts({})
    setSaveError('')
  }
  const saveEdits = async () => {
    if (saving) return
    const edits = editableFiles
      .filter(file => (drafts[file.path] ?? file.after ?? '') !== (file.after ?? ''))
      .map(file => ({ path: file.path, content: drafts[file.path] ?? '' }))
    if (edits.length === 0) {
      setEditing(false)
      setDrafts({})
      setSaveError('')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const result = await bridgePost('/review-save', {
        projectDir, id: annotation.reviewId, files: edits,
      })
      setReview(result.review)
      setEditing(false)
      setDrafts({})
      setExpanded(new Set())
    } catch (reason) {
      const message = String(reason?.message ?? reason)
      setSaveError(message.includes('Unknown bridge action') ? t('reviewHostReloadRequired') : message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="dsh-texedit-review">
        <div className="dsh-texedit-review-head">
          <span className="dsh-texedit-review-title">{t('reviewPending')}</span>
          <button type="button" className="dsh-texedit-status-action dsh-texedit-review-toggle"
            aria-haspopup="dialog" onClick={() => setOpen(true)}>
            {t('reviewShowDiff')}
          </button>
        </div>
        <div className="dsh-texedit-review-actions">
          <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small"
            disabled={busy} onClick={() => submit('reject')}>{t('reviewReject')}</button>
          <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
            disabled={busy} onClick={() => submit('accept')}>{t('reviewAccept')}</button>
        </div>
      </div>
      <dialog ref={dialogRef} className="dsh-texedit-diff-dialog"
        aria-label={t('reviewDiffTitle')}
        onClose={() => { setOpen(false); setEditing(false); setDrafts({}) }}
        onCancel={(event) => {
          if (!editing) return
          event.preventDefault()
          if (!saving) cancelEditing()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !editing && !saving) setOpen(false)
        }}>
        <div className="dsh-texedit-diff-dialog-card">
          <div className="dsh-texedit-diff-dialog-head">
            <span className="dsh-texedit-diff-dialog-title">{t('reviewDiffTitle')}</span>
            <div className="dsh-texedit-diff-dialog-actions">
              {editing ? (
                <>
                  <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small"
                    disabled={saving} onClick={cancelEditing}>{t('reviewCancel')}</button>
                  <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
                    disabled={saving} onClick={() => { void saveEdits() }}>
                    {saving ? t('reviewSavingEdit') : t('reviewConfirmEdit')}
                  </button>
                </>
              ) : (
                <>
                  {editableFiles.length > 0 && (
                    <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small dsh-texedit-btn-primary"
                      onClick={startEditing}>{t('reviewContinueEditing')}</button>
                  )}
                  <button type="button" className="dsh-texedit-btn dsh-texedit-btn-small"
                    onClick={() => setOpen(false)}>{t('reviewClose')}</button>
                </>
              )}
            </div>
          </div>
          <div className="dsh-texedit-diff-dialog-body">
            {editing ? (
              <div className="dsh-texedit-review-edit">
                <div className="dsh-texedit-review-edit-hint">{t('reviewEditHint')}</div>
                {saveError !== '' && <div className="dsh-texedit-review-note-line" role="alert">{saveError}</div>}
                {editableFiles.map(file => (
                  <label className="dsh-texedit-review-edit-file" key={file.path}>
                    <span className="dsh-texedit-review-edit-name" data-texedit-tip={file.path}>{file.path}</span>
                    <textarea className="dsh-texedit-review-edit-input" wrap="off" spellCheck={false}
                      aria-label={file.path} value={drafts[file.path] ?? file.after ?? ''}
                      onChange={event => setDrafts(previous => ({
                        ...previous, [file.path]: event.target.value,
                      }))} />
                  </label>
                ))}
              </div>
            ) : (
              <div className="dsh-texedit-review-details">
                {summaries.length > 0 && (
                  <div className="dsh-texedit-review-summary">
                    <div className="dsh-texedit-review-section-title">{t('reviewDetailsLabel')}</div>
                    {summaries.map((item, index) => (
                      <div className="dsh-texedit-review-summary-item" key={`summary-${index}`}>
                        <span className="dsh-texedit-review-summary-loc">{formatChangeLocation(item)}</span>
                        <div className="dsh-texedit-review-summary-text">{item.summary}</div>
                      </div>
                    ))}
                  </div>
                )}
                {error !== '' && <div className="dsh-texedit-review-note-line" role="alert">{error}</div>}
                {error === '' && loading && review === null && (
                  <div className="dsh-texedit-review-note-line">{t('reviewLoadingDiff')}</div>
                )}
                {files.map(({ file, diff }) => (
                  <div className="dsh-texedit-review-file" key={file.path}>
                    <div className="dsh-texedit-diff-head">
                      <span className="dsh-texedit-diff-fname" data-texedit-tip={file.path}>{file.path}</span>
                      {file.before === null && <span className="dsh-texedit-diff-badge added">{t('reviewFileAdded')}</span>}
                      {file.after === null && <span className="dsh-texedit-diff-badge deleted">{t('reviewFileDeleted')}</span>}
                      <span className="dsh-texedit-diff-stat">
                        {diff.added > 0 && <span className="add">+{diff.added}</span>}
                        {diff.removed > 0 && <span className="del">−{diff.removed}</span>}
                      </span>
                    </div>
                    <div className="dsh-texedit-diff" role="region" tabIndex={0} aria-label={file.path}>
                      <DiffLines file={file} diff={diff} expanded={expanded} onToggleGap={toggleGap} t={t} />
                    </div>
                  </div>
                ))}
                {review !== null && files.length === 0 && (
                  <div className="dsh-texedit-review-note-line">
                    {summaries.length > 0 ? t('reviewSummaryOnly') : t('reviewNoDiff')}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  )
}
