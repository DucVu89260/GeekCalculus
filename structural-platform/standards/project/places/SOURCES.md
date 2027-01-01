# Sources of vn-places.json

Names and codes are public information of the Vietnamese state: Decision 19/2025/QĐ-TTg and the resolutions named in the file. They were taken from these packages, read as text by `build.py`, and the two were compared.

| Package | Used for | Licence |
| --- | --- | --- |
| vietnam-address 0.2.0, admin.json (built from vietnam-address-kit) | names, types, conversion, changes of 2026 | MIT, Copyright (c) 2026 Phuong Trinh Dinh; MIT, Copyright (c) 2026 vietnam-address-kit contributors |
| vn-local-divisions 1.0.1 (built from vietnamadminunits) | check, types of old units, districts joined before 2025-07-01 | MIT, Copyright (c) 2026 mtri-git; MIT, Copyright (c) 2025 Tran Ngoc Minh Hieu |

Comparison: the 3,321 new communes have the same codes and provinces. 22 types differ, all from the two resolutions of 2026. Of 10,039 old units, 33 have one more new commune in the second package; that commune ends with `?` in the file and the page asks the user to choose. Three old districts (Cồn Cỏ, Tân An, Hà Tiên) were under a wrong province in the first package; the second one is used for that. Spelling of about 330 old communes differs; the first package is kept.

The official list was not read directly. Check the names of a real project against its legal papers.

MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
