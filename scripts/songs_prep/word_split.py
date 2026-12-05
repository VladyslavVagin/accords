from songs_prep.chords import is_chord_line


def split_songs(text: str) -> list[str]:
    songs: list[list[str]] = [[]]
    blank = 0
    for line in text.split("\n"):
        if not line.strip():
            blank += 1
            continue
        new_song = blank >= 3 or (blank == 2 and not is_chord_line(line))
        if new_song and songs[-1]:
            songs.append([])
        elif songs[-1]:
            songs[-1] += [""] * blank
        songs[-1].append(line)
        blank = 0
    return ["\n".join(lines) + "\n" for lines in songs if lines]
