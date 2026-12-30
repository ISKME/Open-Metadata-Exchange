##  expire.ctl: when INN removes articles. See expire.ctl(5).
##
##  OME articles are metadata cards that must stay. INN's default removes them after 90 days.
##  The cards are small: about 1 GB per 100,000.
##
##  Format: <newsgroups>:<flag>:<keep at least>:<keep by default>:<keep at most>, in days.
##  The last line that matches a newsgroup wins.

##  How long to remember the Message-ID of an article that is gone (for example cancelled).
##  Forever, because artcutoff is 0 (inn.conf): INN accepts an article of any age, so a peer
##  could otherwise bring it back.
/remember/:never

##  Every newsgroup: never, also when the article has an Expires header. This includes
##  INN's copies of control messages (control.*): a node sends the newgroup messages again
##  to a peer that joins late, so it gets the newsgroups too (#362).
*:A:never:never:never

##  Articles without a known newsgroup (only kept when wanttrash is true).
junk:A:1:90:never
