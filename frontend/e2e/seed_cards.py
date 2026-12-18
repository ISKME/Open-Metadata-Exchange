"""Post the cards that the recorded API responses of the e2e tests are made from.

Run it once on an empty node, then record the responses (see frontend/e2e/README.md).
A second run posts the cards again and changes their ids.

ome.oapen_books gets no cards, so Explore also lists an empty channel.
"""

from server import ome_node
from server.plugins.ome_plugin import EducationResource
from server.schemas import Attachment, Post

ODISEE = "ome.odisee"
OPENSTAX = "ome.openstax"
MIT = "ome.mit_opencourseware"

CARDS = [
    (
        ODISEE,
        EducationResource(
            title="Agile Team Project: course guide",
            description="How the third-year teams plan, build and review their project"
            " in two-week sprints.",
            authors=["Teacher, Ann"],
            subject_tags=["agile", "project management"],
            source_url="https://example.org/odisee/agile-team-project",
            spdx_license_expression="CC-BY-4.0",
        ),
    ),
    (
        ODISEE,
        EducationResource(
            title="Accessible web design: a checklist",
            description="WCAG 2.2 AA in practice: headings, focus, contrast and forms.",
            authors=["Odisee Library"],
            subject_tags=["accessibility", "web design"],
            source_url="https://example.org/odisee/accessible-web-design",
            spdx_license_expression="CC-BY-SA-4.0",
        ),
    ),
    (
        OPENSTAX,
        EducationResource(
            title="Biology 2e",
            description="An introductory biology textbook for science majors, from the"
            " chemistry of life to ecology.",
            authors=["Clark, Mary Ann", "Douglas, Matthew", "Choi, Jung"],
            subject_tags=["biology", "life sciences"],
            source_url="https://openstax.org/details/books/biology-2e",
            spdx_license_expression="CC-BY-4.0",
        ),
    ),
    (
        OPENSTAX,
        EducationResource(
            title="Introductory Statistics 2e",
            description="A one-semester introduction to statistics for students who are"
            " not mathematics or engineering majors.",
            authors=["Illowsky, Barbara", "Dean, Susan"],
            subject_tags=["statistics", "mathematics"],
            source_url="https://openstax.org/details/books/introductory-statistics-2e",
            spdx_license_expression="CC-BY-4.0",
        ),
    ),
    (
        MIT,
        EducationResource(
            title="Introduction to Computer Science and Programming in Python",
            description="MIT 6.0001 (Fall 2016): computation, problem solving and"
            " programming in Python for students with little or no experience.",
            authors=["Bell, Ana", "Grimson, Eric", "Guttag, John"],
            subject_tags=["computer science", "Python"],
            source_url="https://ocw.mit.edu/courses/"
            "6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/",
            spdx_license_expression="CC-BY-NC-SA-4.0",
        ),
    ),
    (
        MIT,
        EducationResource(
            title="Linear Algebra",
            description="MIT 18.06 (Spring 2010): matrix theory and linear algebra,"
            " with the video lectures of Gilbert Strang.",
            authors=["Strang, Gilbert"],
            subject_tags=["linear algebra", "mathematics"],
            source_url="https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/",
            spdx_license_expression="CC-BY-NC-SA-4.0",
        ),
    ),
]


def main() -> None:
    for group, card in CARDS:
        ome_node.create_post(
            Post(
                id=None,
                channels=[group],
                admin_contact="librarian@ome.test",
                subject=card.title,
                body=card.description,
                date=None,
                attachments=[
                    Attachment(
                        filename="metadata.json",
                        mime_subtype="json",
                        data=card.model_dump_json().encode(),
                    )
                ],
            )
        )


if __name__ == "__main__":
    main()
