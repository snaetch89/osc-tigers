import { useState } from 'react'
import { db, must, mustChange } from '../db'
import { hostOf, toUrl } from '../model'
import type { TeamLink } from '../model'
import { useStore } from '../store'
import { ConfirmSheet, Empty, Field, FormSheet, Icon } from '../ui'

export function Links() {
  const { links, editor } = useStore()
  const [sheet, setSheet] = useState<{ kind: 'form'; link?: TeamLink } | { kind: 'delete'; link: TeamLink } | null>(null)
  const close = () => setSheet(null)

  return (
    <>
      <div className="pagehead">
        <h1>Links</h1>
        {editor && <button className="btn primary" onClick={() => setSheet({ kind: 'form' })}><Icon name="plus" size={18} />Add link</button>}
      </div>
      {!links.length && (
        <Empty title="No links yet">
          <p>{editor ? 'Add the league page, your fantasy league or anything else the team needs.' : 'Useful links for the team will show up here.'}</p>
        </Empty>
      )}
      <div className="columns">
        {links.map((l) => (
          <section className="linkcard glass" key={l.id}>
            <a href={l.url} target="_blank" rel="noreferrer">
              <span className="linkicon"><Icon name="link" /></span>
              <span className="grow"><b>{l.title}</b><small>{hostOf(l.url)}</small></span>
              <Icon name="out" size={20} />
            </a>
            {editor && (
              <div className="row-actions">
                <button className="btn small" onClick={() => setSheet({ kind: 'form', link: l })}>Edit</button>
                <button className="btn small" onClick={() => setSheet({ kind: 'delete', link: l })}>Delete</button>
              </div>
            )}
          </section>
        ))}
      </div>
      {sheet?.kind === 'form' && <LinkForm link={sheet.link} onClose={close} />}
      {sheet?.kind === 'delete' && <DeleteLink link={sheet.link} onClose={close} />}
    </>
  )
}

function LinkForm({ link, onClose }: { link?: TeamLink; onClose: () => void }) {
  const { save } = useStore()
  const [address, setAddress] = useState(link?.url ?? '')
  const [title, setTitle] = useState(link?.title ?? '')
  const url = toUrl(address)
  return (
    <FormSheet title={link ? 'Edit link' : 'Add link'} submit={link ? 'Save changes' : 'Save link'} disabled={!url} onClose={onClose}
      onSubmit={() => {
        const row = { url: url!, title: title.trim() || hostOf(url!) }
        return save(() => link
          ? mustChange(db.from('links').update(row).eq('id', link.id).select('id'))
          : must(db.from('links').insert(row)))
      }}>
      <Field label="Link"><input autoFocus inputMode="url" autoComplete="off" autoCapitalize="none" maxLength={1000} placeholder="https://" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
      {address.trim() !== '' && !url && <p className="error" role="alert">That does not look like a web address yet.</p>}
      <Field label="Name" hint="Leave empty to show the web address."><input maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
    </FormSheet>
  )
}

function DeleteLink({ link, onClose }: { link: TeamLink; onClose: () => void }) {
  const { save } = useStore()
  return (
    <ConfirmSheet title="Delete link?" action="Delete link" onClose={onClose}
      onConfirm={() => save(() => mustChange(db.from('links').delete().eq('id', link.id).select('id')))}>
      <p>{link.title} will no longer be shown on this page.</p>
    </ConfirmSheet>
  )
}
