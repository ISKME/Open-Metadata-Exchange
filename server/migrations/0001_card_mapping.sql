-- Which CMS item belongs to which OME card.
-- message_id: the NNTP Message-ID of the article, the OME ID.
-- cms_id and cms_url: the item in this library's CMS (for DSpace the item UUID).
-- source: 'published' when this node posted the item, 'saved' when a librarian
-- saved a card from the network into the CMS.
CREATE TABLE card_mapping (
    message_id text PRIMARY KEY,
    cms_id text NOT NULL,
    cms_url text NOT NULL,
    channel text NOT NULL,
    source text NOT NULL CHECK (source IN ('published', 'saved')),
    saved_at timestamptz NOT NULL DEFAULT now()
);

-- Publishing the same item again adds a new article, so one cms_id can have
-- several rows. The newest one is the head of the thread.
CREATE INDEX card_mapping_cms_id ON card_mapping (cms_id, saved_at DESC);
