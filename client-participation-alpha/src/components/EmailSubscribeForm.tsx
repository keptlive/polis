import React, { useState } from 'react'
import type { Translations } from '../strings/types'

interface EmailSubscribeFormProps {
  s: Translations
  conversation_id: string
}

// Community Forum: subscriptions go through the community hub's notification system
// (its own email and push) instead of Polis's SES sender, which is not configured on
// this deployment.
//
// The forum's pages keep the visitor's account in localStorage under
// "<storagePrefix>-account". PUBLIC_STORAGE_PREFIX must equal the forum's
// storagePrefix (site config), or the two will not share the account.
const ACCOUNT_KEY = (import.meta.env.PUBLIC_STORAGE_PREFIX || 'forum') + '-account'

const subscribeAPI = async (email: string, conversation_id: string) => {
  let stored: Record<string, any> = {}
  try {
    stored = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null') || {}
  } catch {
    // ignore — no prior account on this device
  }
  const acctRes = await fetch('/public/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // The hub treats a missing contact as "remove it", so the account's
    // WhatsApp number (when the forum's WhatsApp bridge is on) goes along.
    body: JSON.stringify({
      channel: 'email',
      contact: email,
      previousAccountId: stored.accountId,
      ...(stored.whatsapp ? { whatsapp: stored.whatsapp } : {})
    })
  })
  const acct = await acctRes.json()
  if (!acctRes.ok || !acct.accountId) throw new Error(acct.error || 'account failed')

  const subRes = await fetch('/public/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId: acct.accountId, zinvite: conversation_id })
  })
  const sub = await subRes.json()
  if (!subRes.ok) throw new Error(sub.error || 'subscribe failed')

  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify({
      ...stored,
      accountId: acct.accountId,
      name: acct.name || stored.name || '',
      channel: 'email',
      contact: email
    }))
  } catch {
    // localStorage unavailable (private mode) — subscription still succeeded
  }
  return sub
}

export default function EmailSubscribeForm({ s, conversation_id }: EmailSubscribeFormProps) {
  const [email, setEmail] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [feedback, setFeedback] = useState<string>('')
  const [errorFeedback, setErrorFeedback] = useState<string>('')

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting || !email.includes('@')) return

    setIsSubmitting(true)
    setFeedback('')
    setErrorFeedback('')

    try {
      await subscribeAPI(email, conversation_id)
      setFeedback(s.notificationsAlreadySubscribed)
    } catch (error) {
      console.error('Subscription failed:', error)
      setErrorFeedback(s.notificationsSubscribeErrorGeneric)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (feedback) {
    return <p style={{ textAlign: 'center', color: '#28a745', fontWeight: 'bold' }}>{feedback}</p>
  }

  return (
    <div className="email-subscribe-container">
      <h2>{s.notificationsGetNotified}</h2>
      <form className="email-subscribe-form" onSubmit={handleSubmit}>
        <input
          type="email"
          placeholder={s.notificationsEnterEmail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          required
        />
        <button
          type="submit"
          className="submit-button"
          disabled={isSubmitting || !email.includes('@')}
        >
          {isSubmitting ? '...' : s.notificationsSubscribeButton}
        </button>
      </form>
      {errorFeedback && <p className="subscribe-error">{errorFeedback}</p>}
    </div>
  )
}
