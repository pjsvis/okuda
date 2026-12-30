# Draft Brief(s)

The following are a list of miscellaneous nits and features that were observed in the Gloam/Okuda merkdown rendering app.

The objective of this document is to act as a scratchpad for brief items prior to the feqtures/nits being collected into a set of actionable briefs.

## Features and Nits

- we should add the root files, except the generated &files to the the list of silcrow candidates
  - ofter we refer to agents.md or system.md so we should allow them to be de-referenced as required
  - otherwise the root files will be seldom looked at and any drift will not be picked up
- HTML Cahier tables should be as wide as they need to be. Just let them spread and use the table background to blend them into the web page
- we would like to provide users with a single install for Gloam and its dependencies
- we need to figure out how to operate the new NPM publishing system
- We should stamp the Cahier with the source repo, filename, and publication date
- Cap the science symbols to what we can do with the available fonts, possibly installed as a dependency if required
- resize to narrower width still needs work as the flow is occassionally broken by rendered lines being a tad too long, possibly just the ellipses are overflowing/wrapping...
- we should compare our wrapping and rendering with Glow in `glow -w 0` mode
- We need an double-tap actuator for the Cahier
- We should review our help text to ensure that we are always providing a visible EXIT sign for the user
- The 99 clone process needs work as we need to spin up a new terminal with the same environment as the current terminal and then spin up Gloam with the currrent document or reference
- we should remove the Gloam Easter Egg where Gloam is given a rubricated umlaut
  - note that the rubricated umlaut works pretty much everywhere except headings
- We should add the progress through the document % indicator
- the @2026-08 onion search feature does not work
  - do we really need it?
  - the text search seems to work just fine for dates

## Documentation Requirements

The following items require documentation. We should try and produce a document that is similar to existing documents, or at least follows accepted guidelines for help files and documentation

- When width resizes the document anchor keeps the middle of the document "tied to the mast" to avoid the text scrolling up and down as the width is adjusted. This allows the user to keep their place.
- Rubricated silcrows allow documents to have their immediate references de-referenced and rendered in the current main document thus preventing a hyperlink style magical mystery tour.
- The Onion Search needs its assumptions and methods explained
- Cahier production needs documented
- Call signs need explained
- Allowable science notation needs documented
- Loose lists and resizable tables need some explanation and justification
- Similarly the overall perceptual benefits of the Okuda rendering system need explained
  - the authoring style guide should be explained in the context of the above
- the shared contextual space for ai-agents and humans needs explanation
- restricted grammar, mermaid diagrams and the actuator keys need explanations
- in the onion search: decisions/ should show the decisions in decending order so that the most recent decision is at the top of the list, similar to our reverse date ordering convention
- in our paragraph stepper we seem to consider the HR at the end of a table to be a paragraph


## Summary

- The above covers most of the observations that I have made and can remember.
- We should review the list and then create briefs to implement the agreed changes.
- Probably best if we review our outstanding briefs, github branches, and td tasks first.
- Please report back with a plan of attack
- Once we have addressed the above we should be in a better position to publish on NPM
- Also we should consider abstracting the minimum required files from Okuda and putting them in a Gloam repo
- the Gloam repo need not be a silo, rather a pre-publication staging post for Gloam
- currently we have a whole load of documents, some of which may be controversial mnd sweary, so we do not really want to unload our whole "second-brain" on the user, rather the user should get a slimmed down set of essential documents 
- this will allow us to continue with our wacky Okuda development process whilst showing our restrained and sensible Gloam application
