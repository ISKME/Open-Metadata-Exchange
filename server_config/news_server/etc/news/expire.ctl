##  expire.ctl: when INN removes articles. See expire.ctl(5).
##
##  OME articles are metadata cards that must stay. INN's default removes them after 90 days,
##  and a peer cannot give them back: INN refuses an article older than artcutoff (inn.conf).
##  The cards are small: about 1 GB per 100,000.
##
##  Format: <newsgroups>:<flag>:<keep at least>:<keep by default>:<keep at most>, in days.
##  The last line that matches a newsgroup wins.

##  Days to remember the Message-ID of an article that is gone. More than artcutoff, or INN
##  could accept the same article twice.
/remember/:11

##  Every newsgroup: never, also when the article has an Expires header.
*:A:never:never:never

##  Not cards: INN's own copies of control messages, and articles without a known newsgroup.
control,control.*,junk:A:1:90:never
