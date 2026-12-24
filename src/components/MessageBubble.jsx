import React from 'react';

/** The shop's real name in place of {shop}; {name} stays, because it is different for each customer. */
export const withShop = (text, shop) => (shop ? (text || '').replaceAll('{shop}', shop) : text || '');

const Slot = ({ children }) => <i className="ms-slot">{children}</i>;
/**
 * A message's words as people read them, never "{name}" or "{shop}". `name` is one real customer who gets it. What is
 * different for each customer and not known here is marked, never invented (the owner, 24 Dec: "no fake things").
 */
export function FilledWords({ text, name, shop, link = <Slot>their link</Slot> }) {
  const words = {
    '{name}': name || <Slot>customer’s name</Slot>, '{shop}': shop || <Slot>shop’s name</Slot>, '{link}': link,
    '{points}': <Slot>their points</Slot>, '{points_value}': <Slot>what their points are worth</Slot>
  };
  return (text || '').split(/(\{(?:name|shop|link|points|points_value)\})/).map((p, i) => <React.Fragment key={i}>{p in words ? words[p] : p}</React.Fragment>);
}

/** The message as a customer sees it on WhatsApp: the picture, its words filled in, and the STOP line that always goes at the end. */
export default function MessageBubble({ text, media, link, shop, name }) {
  return (
    <div className="ms-phone" aria-label={`What ${name || 'a customer'} sees`}>
      <div className="ms-bub">
        {media?.url && <img className="ms-pic" src={media.url} alt="" />}
        <div className="ms-words"><FilledWords text={text} name={name} shop={shop} link={link ? <span className="ms-link">shop.link/d7Kq</span> : null} /></div>
        <div className="ms-stop">{shop || 'Your shop'}. Reply STOP to stop these messages.</div>
      </div>
    </div>
  );
}
