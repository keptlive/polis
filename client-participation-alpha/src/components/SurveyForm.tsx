import React, { useEffect, useRef, useState } from "react"
import { submitComment } from "../api/comments"
import { getConversationToken } from "../lib/auth"
import type { Translations } from "../strings/types"

interface SurveyFormProps {
  s: Translations
  conversation_id: string
  requiresInviteCode?: boolean
}

const submitPerspectiveAPI = async (text: string, conversation_id: string) => {
  const decodedToken = getConversationToken(conversation_id)
  const pid = decodedToken?.pid

  try {
    const resp = await submitComment({
      txt: text.replace(/\n/g, " "),
      conversation_id,
      pid: pid || -1,
      vote: -1,
    })

    window.dispatchEvent(
      new CustomEvent("polis-comment-submitted", {
        detail: { conversation_id },
      })
    )
    console.log("dispatched polis-comment-submitted event")
    return resp
  } catch (error) {
    console.error("Comment submission failed:", error)
    throw error
  }
}

export default function SurveyForm({
  s,
  conversation_id,
  requiresInviteCode = false,
}: SurveyFormProps) {
  const [text, setText] = useState<string>("")
  const [feedback, setFeedback] = useState<string>("")
  const [error, setError] = useState<string>("")
  const [isAuthed, setIsAuthed] = useState<boolean>(
    !!getConversationToken(conversation_id)?.token
  )
  const bannerRef = useRef<HTMLDivElement>(null)
  const maxLength = 400

  useEffect(() => {
    const onInviteOrLogin = () =>
      setIsAuthed(!!getConversationToken(conversation_id)?.token)
    window.addEventListener("invite-code-submitted", onInviteOrLogin)
    window.addEventListener("login-code-submitted", onInviteOrLogin)
    return () => {
      window.removeEventListener("invite-code-submitted", onInviteOrLogin)
      window.removeEventListener("login-code-submitted", onInviteOrLogin)
    }
  }, [conversation_id])

  // Auto-dismiss feedback after 8 seconds
  useEffect(() => {
    if (feedback) {
      const timer = setTimeout(() => setFeedback(""), 8000)
      return () => clearTimeout(timer)
    }
  }, [feedback])

  // Scroll banner into view when it appears
  useEffect(() => {
    if (feedback && bannerRef.current) {
      bannerRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" })
    }
  }, [feedback])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!text.trim()) return

    setFeedback("")
    setError("")
    const submittedText = text
    setText("")

    try {
      await submitPerspectiveAPI(submittedText, conversation_id)
      setFeedback(s.commentSent)
    } catch (err: unknown) {
      console.error("Comment submission failed:", err)

      const error = err as { responseText?: string; message?: string }
      const errorText = error.responseText || error.message || ""
      let errorMessage = s.commentSendFailed

      if (errorText.includes("polis_err_conversation_is_closed")) {
        errorMessage = s.commentErrorConversationClosed
      } else if (errorText.includes("polis_err_comment_duplicate")) {
        errorMessage = s.commentErrorDuplicate
      } else if (errorText.includes("polis_err_xid_required")) {
        errorMessage = s.xidRequired
      } else if (errorText.includes("polis_err_xid_not_allowed")) {
        errorMessage = s.xidRequired
      }

      setError(errorMessage)
      setText(submittedText)
    }
  }

  if (requiresInviteCode && !isAuthed) {
    return null
  }

  return (
    <div>
      <div className="guidelines">
        <p dangerouslySetInnerHTML={{ __html: s.writeCommentHelpText }} />
        <h2>{s.helpWriteListIntro}</h2>
        <ul>
          <li>{s.helpWriteListStandalone}</li>
          <li>{s.helpWriteListRaisNew}</li>
          <li>{s.helpWriteListShort}</li>
        </ul>
        <p dangerouslySetInnerHTML={{ __html: s.tipCommentsRandom }}></p>
      </div>

      {feedback && (
        <div className="comment-success-banner" ref={bannerRef}>
          <span className="comment-success-icon">&#10003;</span>
          <p>{feedback}</p>
        </div>
      )}
      {error && (
        <div className="comment-error-banner">
          <span className="comment-error-icon">!</span>
          <p>{error}</p>
        </div>
      )}

      <form className="submit-form" onSubmit={handleSubmit}>
        <div className="textarea-wrapper">
          <textarea
            placeholder={s.writePrompt}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={maxLength}
          />
          <div className="char-counter">
            {text.length} / {maxLength}
          </div>
        </div>
        <button type="submit" className="submit-button" disabled={!text.trim()}>
          {s.submitComment}
        </button>
      </form>
    </div>
  )
}
