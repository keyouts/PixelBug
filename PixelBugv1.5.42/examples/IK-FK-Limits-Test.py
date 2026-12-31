import base64
import json
import math
import bpy
from mathutils import Matrix, Vector

PAYLOAD = (
    "eyJmb3JtYXQiOiJwaXhlbGJ1Zy1ibGVuZGVyLXNjZW5lIiwidmVyc2lvbiI6MSwic291cmNlSWQiOiJwaXhlbGJ1Zy1pay1may1saW1pdHMtdGVzdCIsIm5h"
    "bWUiOiJJSyBGSyBMaW1pdHMgVGVzdCIsImRpbWVuc2lvbnMiOlsxNiwyNCw4XSwiZ2VvbWV0cnkiOiJzdXJmYWNlIiwiZGVmb3JtYXRpb24iOiJzbW9vdGgi"
    "LCJtYXRlcmlhbHMiOltbIm1hdHRlLWYwYzc4YyIsIiNmMGM3OGMiLCJtYXR0ZSJdLFsibWF0dGUtNjU5YjljIiwiIzY1OWI5YyIsIm1hdHRlIl0sWyJtYXR0"
    "ZS01NzVmNzkiLCIjNTc1Zjc5IiwibWF0dGUiXSxbIm1hdHRlLTc3OTRjOCIsIiM3Nzk0YzgiLCJtYXR0ZSJdLFsibWF0dGUtYzU4YzY4IiwiI2M1OGM2OCIs"
    "Im1hdHRlIl0sWyJtYXR0ZS0zOTNiNGEiLCIjMzkzYjRhIiwibWF0dGUiXV0sImJvbmVzIjpbeyJpZCI6ImJvbmUtcm9vdCIsIm5hbWUiOiJSb290Iiwic291"
    "cmNlTmFtZSI6IlJvb3QiLCJwYXJ0SWQiOiJyb290IiwicGFyZW50Qm9uZUlkIjoiIiwiaGVhZEpvaW50SWQiOiJqb2ludC1yb290LWhlYWQiLCJ0YWlsSm9p"
    "bnRJZCI6ImpvaW50LXJvb3QiLCJoZWFkIjpbOCw2LDRdLCJ0YWlsIjpbOCwxMiw0XSwiaGVhZEdsdGYiOls4LDE4LDRdLCJ0YWlsR2x0ZiI6WzgsMTIsNF0s"
    "ImhlYWRCbGVuZGVyIjpbOCwtNCwxOF0sInRhaWxCbGVuZGVyIjpbOCwtNCwxMl0sInJvbGxEZWdyZWVzIjowLCJkZWZvcm0iOnRydWUsImNvbm5lY3RlZCI6"
    "ZmFsc2UsImJpbmRSYWRpdXMiOjEuNSwiYm91bmRWb3hlbENvdW50IjoyMTZ9LHsiaWQiOiJib25lLWhpcC1sIiwibmFtZSI6IkhpcC5MIiwic291cmNlTmFt"
    "ZSI6IkhpcC5MIiwicGFydElkIjoiaGlwLWwiLCJwYXJlbnRCb25lSWQiOiJib25lLXJvb3QiLCJoZWFkSm9pbnRJZCI6ImpvaW50LXJvb3QiLCJ0YWlsSm9p"
    "bnRJZCI6ImpvaW50LWhpcC1sIiwiaGVhZCI6WzgsMTIsNF0sInRhaWwiOls1LDEyLDRdLCJoZWFkR2x0ZiI6WzgsMTIsNF0sInRhaWxHbHRmIjpbNSwxMiw0"
    "XSwiaGVhZEJsZW5kZXIiOls4LC00LDEyXSwidGFpbEJsZW5kZXIiOls1LC00LDEyXSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1ZSwiY29ubmVjdGVk"
    "Ijp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3VudCI6MH0seyJpZCI6ImJvbmUtdGhpZ2gtbCIsIm5hbWUiOiJUaGlnaC5MIiwic291cmNl"
    "TmFtZSI6IlRoaWdoLkwiLCJwYXJ0SWQiOiJ0aGlnaC1sIiwicGFyZW50Qm9uZUlkIjoiYm9uZS1oaXAtbCIsImhlYWRKb2ludElkIjoiam9pbnQtaGlwLWwi"
    "LCJ0YWlsSm9pbnRJZCI6ImpvaW50LXRoaWdoLWwiLCJoZWFkIjpbNSwxMiw0XSwidGFpbCI6WzUsMTcsNV0sImhlYWRHbHRmIjpbNSwxMiw0XSwidGFpbEds"
    "dGYiOls1LDcsNV0sImhlYWRCbGVuZGVyIjpbNSwtNCwxMl0sInRhaWxCbGVuZGVyIjpbNSwtNSw3XSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1ZSwi"
    "Y29ubmVjdGVkIjp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3VudCI6MTZ9LHsiaWQiOiJib25lLXNoaW4tbCIsIm5hbWUiOiJTaGluLkwi"
    "LCJzb3VyY2VOYW1lIjoiU2hpbi5MIiwicGFydElkIjoic2hpbi1sIiwicGFyZW50Qm9uZUlkIjoiYm9uZS10aGlnaC1sIiwiaGVhZEpvaW50SWQiOiJqb2lu"
    "dC10aGlnaC1sIiwidGFpbEpvaW50SWQiOiJqb2ludC1zaGluLWwiLCJoZWFkIjpbNSwxNyw1XSwidGFpbCI6WzUsMjMsNF0sImhlYWRHbHRmIjpbNSw3LDVd"
    "LCJ0YWlsR2x0ZiI6WzUsMSw0XSwiaGVhZEJsZW5kZXIiOls1LC01LDddLCJ0YWlsQmxlbmRlciI6WzUsLTQsMV0sInJvbGxEZWdyZWVzIjowLCJkZWZvcm0i"
    "OnRydWUsImNvbm5lY3RlZCI6dHJ1ZSwiYmluZFJhZGl1cyI6MS41LCJib3VuZFZveGVsQ291bnQiOjI0LCJyb3RhdGlvbkxpbWl0cyI6eyJ4Ijp7Im1pbiI6"
    "LTM1LCJtYXgiOjQ1fSwieSI6eyJtaW4iOjAsIm1heCI6MH0sInoiOnsibWluIjowLCJtYXgiOjB9fSwibGltaXRaIjpbMCwtMC45ODYzOTM5MjM4MzIxNDQs"
    "LTAuMTY0Mzk4OTg3MzA1MzU3MzJdfSx7ImlkIjoiYm9uZS1mb290LWwiLCJuYW1lIjoiRm9vdC5MIiwic291cmNlTmFtZSI6IkZvb3QuTCIsInBhcnRJZCI6"
    "ImZvb3QtbCIsInBhcmVudEJvbmVJZCI6ImJvbmUtc2hpbi1sIiwiaGVhZEpvaW50SWQiOiJqb2ludC1zaGluLWwiLCJ0YWlsSm9pbnRJZCI6ImpvaW50LWZv"
    "b3QtbCIsImhlYWQiOls1LDIzLDRdLCJ0YWlsIjpbNSwyMyw3XSwiaGVhZEdsdGYiOls1LDEsNF0sInRhaWxHbHRmIjpbNSwxLDddLCJoZWFkQmxlbmRlciI6"
    "WzUsLTQsMV0sInRhaWxCbGVuZGVyIjpbNSwtNywxXSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1ZSwiY29ubmVjdGVkIjp0cnVlLCJiaW5kUmFkaXVz"
    "IjoxLjUsImJvdW5kVm94ZWxDb3VudCI6OH0seyJpZCI6ImJvbmUtaGlwLXIiLCJuYW1lIjoiSGlwLlIiLCJzb3VyY2VOYW1lIjoiSGlwLlIiLCJwYXJ0SWQi"
    "OiJoaXAtciIsInBhcmVudEJvbmVJZCI6ImJvbmUtcm9vdCIsImhlYWRKb2ludElkIjoiam9pbnQtcm9vdCIsInRhaWxKb2ludElkIjoiam9pbnQtaGlwLXIi"
    "LCJoZWFkIjpbOCwxMiw0XSwidGFpbCI6WzExLDEyLDRdLCJoZWFkR2x0ZiI6WzgsMTIsNF0sInRhaWxHbHRmIjpbMTEsMTIsNF0sImhlYWRCbGVuZGVyIjpb"
    "OCwtNCwxMl0sInRhaWxCbGVuZGVyIjpbMTEsLTQsMTJdLCJyb2xsRGVncmVlcyI6MCwiZGVmb3JtIjp0cnVlLCJjb25uZWN0ZWQiOnRydWUsImJpbmRSYWRp"
    "dXMiOjEuNSwiYm91bmRWb3hlbENvdW50IjowfSx7ImlkIjoiYm9uZS10aGlnaC1yIiwibmFtZSI6IlRoaWdoLlIiLCJzb3VyY2VOYW1lIjoiVGhpZ2guUiIs"
    "InBhcnRJZCI6InRoaWdoLXIiLCJwYXJlbnRCb25lSWQiOiJib25lLWhpcC1yIiwiaGVhZEpvaW50SWQiOiJqb2ludC1oaXAtciIsInRhaWxKb2ludElkIjoi"
    "am9pbnQtdGhpZ2gtciIsImhlYWQiOlsxMSwxMiw0XSwidGFpbCI6WzExLDE3LDVdLCJoZWFkR2x0ZiI6WzExLDEyLDRdLCJ0YWlsR2x0ZiI6WzExLDcsNV0s"
    "ImhlYWRCbGVuZGVyIjpbMTEsLTQsMTJdLCJ0YWlsQmxlbmRlciI6WzExLC01LDddLCJyb2xsRGVncmVlcyI6MCwiZGVmb3JtIjp0cnVlLCJjb25uZWN0ZWQi"
    "OnRydWUsImJpbmRSYWRpdXMiOjEuNSwiYm91bmRWb3hlbENvdW50IjoxNn0seyJpZCI6ImJvbmUtc2hpbi1yIiwibmFtZSI6IlNoaW4uUiIsInNvdXJjZU5h"
    "bWUiOiJTaGluLlIiLCJwYXJ0SWQiOiJzaGluLXIiLCJwYXJlbnRCb25lSWQiOiJib25lLXRoaWdoLXIiLCJoZWFkSm9pbnRJZCI6ImpvaW50LXRoaWdoLXIi"
    "LCJ0YWlsSm9pbnRJZCI6ImpvaW50LXNoaW4tciIsImhlYWQiOlsxMSwxNyw1XSwidGFpbCI6WzExLDIzLDRdLCJoZWFkR2x0ZiI6WzExLDcsNV0sInRhaWxH"
    "bHRmIjpbMTEsMSw0XSwiaGVhZEJsZW5kZXIiOlsxMSwtNSw3XSwidGFpbEJsZW5kZXIiOlsxMSwtNCwxXSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1"
    "ZSwiY29ubmVjdGVkIjp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3VudCI6MjQsInJvdGF0aW9uTGltaXRzIjp7IngiOnsibWluIjotMTAs"
    "Im1heCI6MTB9LCJ5Ijp7Im1pbiI6MCwibWF4IjowfSwieiI6eyJtaW4iOjAsIm1heCI6MH19LCJsaW1pdFoiOlswLC0wLjk4NjM5MzkyMzgzMjE0NCwtMC4x"
    "NjQzOTg5ODczMDUzNTczMl19LHsiaWQiOiJib25lLWZvb3QtciIsIm5hbWUiOiJGb290LlIiLCJzb3VyY2VOYW1lIjoiRm9vdC5SIiwicGFydElkIjoiZm9v"
    "dC1yIiwicGFyZW50Qm9uZUlkIjoiYm9uZS1zaGluLXIiLCJoZWFkSm9pbnRJZCI6ImpvaW50LXNoaW4tciIsInRhaWxKb2ludElkIjoiam9pbnQtZm9vdC1y"
    "IiwiaGVhZCI6WzExLDIzLDRdLCJ0YWlsIjpbMTEsMjMsN10sImhlYWRHbHRmIjpbMTEsMSw0XSwidGFpbEdsdGYiOlsxMSwxLDddLCJoZWFkQmxlbmRlciI6"
    "WzExLC00LDFdLCJ0YWlsQmxlbmRlciI6WzExLC03LDFdLCJyb2xsRGVncmVlcyI6MCwiZGVmb3JtIjp0cnVlLCJjb25uZWN0ZWQiOnRydWUsImJpbmRSYWRp"
    "dXMiOjEuNSwiYm91bmRWb3hlbENvdW50Ijo4fV0sImlrQ2hhaW5zIjpbeyJ1cHBlckJvbmVJZCI6ImJvbmUtdGhpZ2gtbCIsImVuZEJvbmVJZCI6ImJvbmUt"
    "c2hpbi1sIiwiZm9vdEJvbmVJZCI6ImJvbmUtZm9vdC1sIiwidGFyZ2V0IjpbNSwtNCwxXSwicG9sZSI6WzUsLTEyLDddLCJlbmFibGVkIjpmYWxzZX0seyJ1"
    "cHBlckJvbmVJZCI6ImJvbmUtdGhpZ2gtciIsImVuZEJvbmVJZCI6ImJvbmUtc2hpbi1yIiwiZm9vdEJvbmVJZCI6ImJvbmUtZm9vdC1yIiwidGFyZ2V0Ijpb"
    "MTEsLTQsMV0sInBvbGUiOlsxMSwtMTIsN119XSwicG9zZVNraW4iOlt7ImlkIjoiYm9uZS1yb290IiwibWF0cml4IjpbMSwwLDAsMCwwLDEsMCwwLDAsMCwx"
    "LDAsMCwwLDAsMV19LHsiaWQiOiJib25lLWhpcC1sIiwibWF0cml4IjpbMSwwLDAsMCwwLDEsMCwwLDAsMCwxLDAsMCwwLDAsMV19LHsiaWQiOiJib25lLXRo"
    "aWdoLWwiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwtMi43NzU1NTc1NjE1NjI4OTE0ZS0xNywwLDAsMCwxLDAsMCwtMS43NzYzNTY4Mzk0MDAyNTA1ZS0xNSwt"
    "OC44ODE3ODQxOTcwMDEyNTJlLTE2LDFdfSx7ImlkIjoiYm9uZS1zaGluLWwiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwtMi43NzU1NTc1NjE1NjI4OTE0ZS0x"
    "NywwLDAsOC4zMjY2NzI2ODQ2ODg2NzRlLTE3LDEsMCw4Ljg4MTc4NDE5NzAwMTI1MmUtMTYsLTMuNTUyNzEzNjc4ODAwNTAxZS0xNSwtOC44ODE3ODQxOTcw"
    "MDEyNTJlLTE2LDFdfSx7ImlkIjoiYm9uZS1mb290LWwiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwtMi43NzU1NTc1NjE1NjI4OTE0ZS0xNywwLDAsOC4zMjY2"
    "NzI2ODQ2ODg2NzRlLTE3LDEsMCw4Ljg4MTc4NDE5NzAwMTI1MmUtMTYsMCwtNC40NDA4OTIwOTg1MDA2MjZlLTE2LDFdfSx7ImlkIjoiYm9uZS1oaXAtciIs"
    "Im1hdHJpeCI6WzEsMCwwLDAsMCwxLDAsMCwwLDAsMSwwLDAsMCwwLDFdfSx7ImlkIjoiYm9uZS10aGlnaC1yIiwibWF0cml4IjpbMSwwLDAsMCwwLDEsLTIu"
    "Nzc1NTU3NTYxNTYyODkxNGUtMTcsMCwwLDAsMSwwLDAsLTEuNzc2MzU2ODM5NDAwMjUwNWUtMTUsLTguODgxNzg0MTk3MDAxMjUyZS0xNiwxXX0seyJpZCI6"
    "ImJvbmUtc2hpbi1yIiwibWF0cml4IjpbMSwwLDAsMCwwLDEsLTIuNzc1NTU3NTYxNTYyODkxNGUtMTcsMCwwLDguMzI2NjcyNjg0Njg4Njc0ZS0xNywxLDAs"
    "LTEuNzc2MzU2ODM5NDAwMjUwNWUtMTUsLTMuNTUyNzEzNjc4ODAwNTAxZS0xNSwtOC44ODE3ODQxOTcwMDEyNTJlLTE2LDFdfSx7ImlkIjoiYm9uZS1mb290"
    "LXIiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwtMi43NzU1NTc1NjE1NjI4OTE0ZS0xNywwLDAsOC4zMjY2NzI2ODQ2ODg2NzRlLTE3LDEsMCwtMS43NzYzNTY4"
    "Mzk0MDAyNTA1ZS0xNSwwLC00LjQ0MDg5MjA5ODUwMDYyNmUtMTYsMV19XSwiY3ViZXMiOltbNiwxLDIsMCwwLFtbMCwxXV1dLFs3LDEsMiwwLDAsW1swLDFd"
    "XV0sWzgsMSwyLDAsMCxbWzAsMV1dXSxbOSwxLDIsMCwwLFtbMCwxXV1dLFs2LDIsMiwwLDAsW1swLDFdXV0sWzcsMiwyLDAsMCxbWzAsMV1dXSxbOCwyLDIs"
    "MCwwLFtbMCwxXV1dLFs5LDIsMiwwLDAsW1swLDFdXV0sWzYsMywyLDAsMCxbWzAsMV1dXSxbNywzLDIsMCwwLFtbMCwxXV1dLFs4LDMsMiwwLDAsW1swLDFd"
    "XV0sWzksMywyLDAsMCxbWzAsMV1dXSxbNiw0LDIsMCwwLFtbMCwxXV1dLFs3LDQsMiwwLDAsW1swLDFdXV0sWzgsNCwyLDAsMCxbWzAsMV1dXSxbOSw0LDIs"
    "MCwwLFtbMCwxXV1dLFs2LDUsMiwxLDAsW1swLDFdXV0sWzcsNSwyLDEsMCxbWzAsMV1dXSxbOCw1LDIsMSwwLFtbMCwxXV1dLFs5LDUsMiwxLDAsW1swLDFd"
    "XV0sWzYsNiwyLDEsMCxbWzAsMV1dXSxbNyw2LDIsMSwwLFtbMCwxXV1dLFs4LDYsMiwxLDAsW1swLDFdXV0sWzksNiwyLDEsMCxbWzAsMV1dXSxbNiw3LDIs"
    "MSwwLFtbMCwxXV1dLFs3LDcsMiwxLDAsW1swLDFdXV0sWzgsNywyLDEsMCxbWzAsMV1dXSxbOSw3LDIsMSwwLFtbMCwxXV1dLFs2LDgsMiwxLDAsW1swLDFd"
    "XV0sWzcsOCwyLDEsMCxbWzAsMV1dXSxbOCw4LDIsMSwwLFtbMCwxXV1dLFs5LDgsMiwxLDAsW1swLDFdXV0sWzYsOSwyLDEsMCxbWzAsMV1dXSxbNyw5LDIs"
    "MSwwLFtbMCwxXV1dLFs4LDksMiwxLDAsW1swLDFdXV0sWzksOSwyLDEsMCxbWzAsMV1dXSxbNiwxMCwyLDEsMCxbWzAsMV1dXSxbNywxMCwyLDEsMCxbWzAs"
    "MV1dXSxbOCwxMCwyLDEsMCxbWzAsMV1dXSxbOSwxMCwyLDEsMCxbWzAsMV1dXSxbNiwxLDMsMCwwLFtbMCwxXV1dLFs3LDEsMywwLDAsW1swLDFdXV0sWzgs"
    "MSwzLDAsMCxbWzAsMV1dXSxbOSwxLDMsMCwwLFtbMCwxXV1dLFs2LDIsMywwLDAsW1swLDFdXV0sWzcsMiwzLDAsMCxbWzAsMV1dXSxbOCwyLDMsMCwwLFtb"
    "MCwxXV1dLFs5LDIsMywwLDAsW1swLDFdXV0sWzYsMywzLDAsMCxbWzAsMV1dXSxbNywzLDMsMCwwLFtbMCwxXV1dLFs4LDMsMywwLDAsW1swLDFdXV0sWzks"
    "MywzLDAsMCxbWzAsMV1dXSxbNiw0LDMsMCwwLFtbMCwxXV1dLFs3LDQsMywwLDAsW1swLDFdXV0sWzgsNCwzLDAsMCxbWzAsMV1dXSxbOSw0LDMsMCwwLFtb"
    "MCwxXV1dLFs2LDUsMywxLDAsW1swLDFdXV0sWzcsNSwzLDEsMCxbWzAsMV1dXSxbOCw1LDMsMSwwLFtbMCwxXV1dLFs5LDUsMywxLDAsW1swLDFdXV0sWzQs"
    "NiwzLDEsMCxbWzAsMV1dXSxbNSw2LDMsMSwwLFtbMCwxXV1dLFs2LDYsMywxLDAsW1swLDFdXV0sWzcsNiwzLDEsMCxbWzAsMV1dXSxbOCw2LDMsMSwwLFtb"
    "MCwxXV1dLFs5LDYsMywxLDAsW1swLDFdXV0sWzEwLDYsMywxLDAsW1swLDFdXV0sWzExLDYsMywxLDAsW1swLDFdXV0sWzQsNywzLDEsMCxbWzAsMV1dXSxb"
    "NSw3LDMsMSwwLFtbMCwxXV1dLFs2LDcsMywxLDAsW1swLDFdXV0sWzcsNywzLDEsMCxbWzAsMV1dXSxbOCw3LDMsMSwwLFtbMCwxXV1dLFs5LDcsMywxLDAs"
    "W1swLDFdXV0sWzEwLDcsMywxLDAsW1swLDFdXV0sWzExLDcsMywxLDAsW1swLDFdXV0sWzQsOCwzLDEsMCxbWzAsMV1dXSxbNSw4LDMsMSwwLFtbMCwxXV1d"
    "LFs2LDgsMywxLDAsW1swLDFdXV0sWzcsOCwzLDEsMCxbWzAsMV1dXSxbOCw4LDMsMSwwLFtbMCwxXV1dLFs5LDgsMywxLDAsW1swLDFdXV0sWzEwLDgsMywx"
    "LDAsW1swLDFdXV0sWzExLDgsMywxLDAsW1swLDFdXV0sWzQsOSwzLDEsMCxbWzAsMV1dXSxbNSw5LDMsMSwwLFtbMCwxXV1dLFs2LDksMywxLDAsW1swLDFd"
    "XV0sWzcsOSwzLDEsMCxbWzAsMV1dXSxbOCw5LDMsMSwwLFtbMCwxXV1dLFs5LDksMywxLDAsW1swLDFdXV0sWzEwLDksMywxLDAsW1swLDFdXV0sWzExLDks"
    "MywxLDAsW1swLDFdXV0sWzYsMTAsMywxLDAsW1swLDFdXV0sWzcsMTAsMywxLDAsW1swLDFdXV0sWzgsMTAsMywxLDAsW1swLDFdXV0sWzksMTAsMywxLDAs"
    "W1swLDFdXV0sWzUsMTEsMywyLDAsW1swLDFdXV0sWzYsMTEsMywyLDAsW1swLDFdXV0sWzcsMTEsMywyLDAsW1swLDFdXV0sWzgsMTEsMywyLDAsW1swLDFd"
    "XV0sWzksMTEsMywyLDAsW1swLDFdXV0sWzEwLDExLDMsMiwwLFtbMCwxXV1dLFs1LDEyLDMsMiwwLFtbMCwxXV1dLFs2LDEyLDMsMiwwLFtbMCwxXV1dLFs3"
    "LDEyLDMsMiwwLFtbMCwxXV1dLFs4LDEyLDMsMiwwLFtbMCwxXV1dLFs5LDEyLDMsMiwwLFtbMCwxXV1dLFsxMCwxMiwzLDIsMCxbWzAsMV1dXSxbNCwxMywz"
    "LDMsMixbWzIsMV1dXSxbNSwxMywzLDMsMixbWzIsMV1dXSxbMTAsMTMsMyw0LDYsW1s2LDFdXV0sWzExLDEzLDMsNCw2LFtbNiwxXV1dLFs0LDE0LDMsMywy"
    "LFtbMiwxXV1dLFs1LDE0LDMsMywyLFtbMiwxXV1dLFsxMCwxNCwzLDQsNixbWzYsMV1dXSxbMTEsMTQsMyw0LDYsW1s2LDFdXV0sWzQsMTUsMywzLDIsW1sy"
    "LDFdXV0sWzUsMTUsMywzLDIsW1syLDFdXV0sWzEwLDE1LDMsNCw2LFtbNiwxXV1dLFsxMSwxNSwzLDQsNixbWzYsMV1dXSxbNCwxNiwzLDMsMixbWzIsMV1d"
    "XSxbNSwxNiwzLDMsMixbWzIsMV1dXSxbMTAsMTYsMyw0LDYsW1s2LDFdXV0sWzExLDE2LDMsNCw2LFtbNiwxXV1dLFs0LDE3LDMsMywzLFtbMywxXV1dLFs1"
    "LDE3LDMsMywzLFtbMywxXV1dLFsxMCwxNywzLDQsNyxbWzcsMV1dXSxbMTEsMTcsMyw0LDcsW1s3LDFdXV0sWzQsMTgsMywzLDMsW1szLDFdXV0sWzUsMTgs"
    "MywzLDMsW1szLDFdXV0sWzEwLDE4LDMsNCw3LFtbNywxXV1dLFsxMSwxOCwzLDQsNyxbWzcsMV1dXSxbNCwxOSwzLDMsMyxbWzMsMV1dXSxbNSwxOSwzLDMs"
    "MyxbWzMsMV1dXSxbMTAsMTksMyw0LDcsW1s3LDFdXV0sWzExLDE5LDMsNCw3LFtbNywxXV1dLFs0LDIwLDMsMywzLFtbMywxXV1dLFs1LDIwLDMsMywzLFtb"
    "MywxXV1dLFsxMCwyMCwzLDQsNyxbWzcsMV1dXSxbMTEsMjAsMyw0LDcsW1s3LDFdXV0sWzQsMjEsMywzLDMsW1szLDFdXV0sWzUsMjEsMywzLDMsW1szLDFd"
    "XV0sWzEwLDIxLDMsNCw3LFtbNywxXV1dLFsxMSwyMSwzLDQsNyxbWzcsMV1dXSxbNCwyMiwzLDMsMyxbWzMsMV1dXSxbNSwyMiwzLDMsMyxbWzMsMV1dXSxb"
    "MTAsMjIsMyw0LDcsW1s3LDFdXV0sWzExLDIyLDMsNCw3LFtbNywxXV1dLFs0LDIzLDMsNSw0LFtbNCwxXV1dLFs1LDIzLDMsNSw0LFtbNCwxXV1dLFsxMCwy"
    "MywzLDUsOCxbWzgsMV1dXSxbMTEsMjMsMyw1LDgsW1s4LDFdXV0sWzYsMSw0LDAsMCxbWzAsMV1dXSxbNywxLDQsMCwwLFtbMCwxXV1dLFs4LDEsNCwwLDAs"
    "W1swLDFdXV0sWzksMSw0LDAsMCxbWzAsMV1dXSxbNiwyLDQsMCwwLFtbMCwxXV1dLFs3LDIsNCwwLDAsW1swLDFdXV0sWzgsMiw0LDAsMCxbWzAsMV1dXSxb"
    "OSwyLDQsMCwwLFtbMCwxXV1dLFs2LDMsNCwwLDAsW1swLDFdXV0sWzcsMyw0LDAsMCxbWzAsMV1dXSxbOCwzLDQsMCwwLFtbMCwxXV1dLFs5LDMsNCwwLDAs"
    "W1swLDFdXV0sWzYsNCw0LDAsMCxbWzAsMV1dXSxbNyw0LDQsMCwwLFtbMCwxXV1dLFs4LDQsNCwwLDAsW1swLDFdXV0sWzksNCw0LDAsMCxbWzAsMV1dXSxb"
    "Niw1LDQsMSwwLFtbMCwxXV1dLFs3LDUsNCwxLDAsW1swLDFdXV0sWzgsNSw0LDEsMCxbWzAsMV1dXSxbOSw1LDQsMSwwLFtbMCwxXV1dLFs0LDYsNCwxLDAs"
    "W1swLDFdXV0sWzUsNiw0LDEsMCxbWzAsMV1dXSxbNiw2LDQsMSwwLFtbMCwxXV1dLFs3LDYsNCwxLDAsW1swLDFdXV0sWzgsNiw0LDEsMCxbWzAsMV1dXSxb"
    "OSw2LDQsMSwwLFtbMCwxXV1dLFsxMCw2LDQsMSwwLFtbMCwxXV1dLFsxMSw2LDQsMSwwLFtbMCwxXV1dLFs0LDcsNCwxLDAsW1swLDFdXV0sWzUsNyw0LDEs"
    "MCxbWzAsMV1dXSxbNiw3LDQsMSwwLFtbMCwxXV1dLFs3LDcsNCwxLDAsW1swLDFdXV0sWzgsNyw0LDEsMCxbWzAsMV1dXSxbOSw3LDQsMSwwLFtbMCwxXV1d"
    "LFsxMCw3LDQsMSwwLFtbMCwxXV1dLFsxMSw3LDQsMSwwLFtbMCwxXV1dLFs0LDgsNCwxLDAsW1swLDFdXV0sWzUsOCw0LDEsMCxbWzAsMV1dXSxbNiw4LDQs"
    "MSwwLFtbMCwxXV1dLFs3LDgsNCwxLDAsW1swLDFdXV0sWzgsOCw0LDEsMCxbWzAsMV1dXSxbOSw4LDQsMSwwLFtbMCwxXV1dLFsxMCw4LDQsMSwwLFtbMCwx"
    "XV1dLFsxMSw4LDQsMSwwLFtbMCwxXV1dLFs0LDksNCwxLDAsW1swLDFdXV0sWzUsOSw0LDEsMCxbWzAsMV1dXSxbNiw5LDQsMSwwLFtbMCwxXV1dLFs3LDks"
    "NCwxLDAsW1swLDFdXV0sWzgsOSw0LDEsMCxbWzAsMV1dXSxbOSw5LDQsMSwwLFtbMCwxXV1dLFsxMCw5LDQsMSwwLFtbMCwxXV1dLFsxMSw5LDQsMSwwLFtb"
    "MCwxXV1dLFs2LDEwLDQsMSwwLFtbMCwxXV1dLFs3LDEwLDQsMSwwLFtbMCwxXV1dLFs4LDEwLDQsMSwwLFtbMCwxXV1dLFs5LDEwLDQsMSwwLFtbMCwxXV1d"
    "LFs1LDExLDQsMiwwLFtbMCwxXV1dLFs2LDExLDQsMiwwLFtbMCwxXV1dLFs3LDExLDQsMiwwLFtbMCwxXV1dLFs4LDExLDQsMiwwLFtbMCwxXV1dLFs5LDEx"
    "LDQsMiwwLFtbMCwxXV1dLFsxMCwxMSw0LDIsMCxbWzAsMV1dXSxbNSwxMiw0LDIsMCxbWzAsMV1dXSxbNiwxMiw0LDIsMCxbWzAsMV1dXSxbNywxMiw0LDIs"
    "MCxbWzAsMV1dXSxbOCwxMiw0LDIsMCxbWzAsMV1dXSxbOSwxMiw0LDIsMCxbWzAsMV1dXSxbMTAsMTIsNCwyLDAsW1swLDFdXV0sWzQsMTMsNCwzLDIsW1sy"
    "LDFdXV0sWzUsMTMsNCwzLDIsW1syLDFdXV0sWzEwLDEzLDQsNCw2LFtbNiwxXV1dLFsxMSwxMyw0LDQsNixbWzYsMV1dXSxbNCwxNCw0LDMsMixbWzIsMV1d"
    "XSxbNSwxNCw0LDMsMixbWzIsMV1dXSxbMTAsMTQsNCw0LDYsW1s2LDFdXV0sWzExLDE0LDQsNCw2LFtbNiwxXV1dLFs0LDE1LDQsMywyLFtbMiwxXV1dLFs1"
    "LDE1LDQsMywyLFtbMiwxXV1dLFsxMCwxNSw0LDQsNixbWzYsMV1dXSxbMTEsMTUsNCw0LDYsW1s2LDFdXV0sWzQsMTYsNCwzLDIsW1syLDFdXV0sWzUsMTYs"
    "NCwzLDIsW1syLDFdXV0sWzEwLDE2LDQsNCw2LFtbNiwxXV1dLFsxMSwxNiw0LDQsNixbWzYsMV1dXSxbNCwxNyw0LDMsMyxbWzMsMV1dXSxbNSwxNyw0LDMs"
    "MyxbWzMsMV1dXSxbMTAsMTcsNCw0LDcsW1s3LDFdXV0sWzExLDE3LDQsNCw3LFtbNywxXV1dLFs0LDE4LDQsMywzLFtbMywxXV1dLFs1LDE4LDQsMywzLFtb"
    "MywxXV1dLFsxMCwxOCw0LDQsNyxbWzcsMV1dXSxbMTEsMTgsNCw0LDcsW1s3LDFdXV0sWzQsMTksNCwzLDMsW1szLDFdXV0sWzUsMTksNCwzLDMsW1szLDFd"
    "XV0sWzEwLDE5LDQsNCw3LFtbNywxXV1dLFsxMSwxOSw0LDQsNyxbWzcsMV1dXSxbNCwyMCw0LDMsMyxbWzMsMV1dXSxbNSwyMCw0LDMsMyxbWzMsMV1dXSxb"
    "MTAsMjAsNCw0LDcsW1s3LDFdXV0sWzExLDIwLDQsNCw3LFtbNywxXV1dLFs0LDIxLDQsMywzLFtbMywxXV1dLFs1LDIxLDQsMywzLFtbMywxXV1dLFsxMCwy"
    "MSw0LDQsNyxbWzcsMV1dXSxbMTEsMjEsNCw0LDcsW1s3LDFdXV0sWzQsMjIsNCwzLDMsW1szLDFdXV0sWzUsMjIsNCwzLDMsW1szLDFdXV0sWzEwLDIyLDQs"
    "NCw3LFtbNywxXV1dLFsxMSwyMiw0LDQsNyxbWzcsMV1dXSxbNCwyMyw0LDUsNCxbWzQsMV1dXSxbNSwyMyw0LDUsNCxbWzQsMV1dXSxbMTAsMjMsNCw1LDgs"
    "W1s4LDFdXV0sWzExLDIzLDQsNSw4LFtbOCwxXV1dLFs2LDEsNSwwLDAsW1swLDFdXV0sWzcsMSw1LDAsMCxbWzAsMV1dXSxbOCwxLDUsMCwwLFtbMCwxXV1d"
    "LFs5LDEsNSwwLDAsW1swLDFdXV0sWzYsMiw1LDAsMCxbWzAsMV1dXSxbNywyLDUsMCwwLFtbMCwxXV1dLFs4LDIsNSwwLDAsW1swLDFdXV0sWzksMiw1LDAs"
    "MCxbWzAsMV1dXSxbNiwzLDUsMCwwLFtbMCwxXV1dLFs3LDMsNSwwLDAsW1swLDFdXV0sWzgsMyw1LDAsMCxbWzAsMV1dXSxbOSwzLDUsMCwwLFtbMCwxXV1d"
    "LFs2LDQsNSwwLDAsW1swLDFdXV0sWzcsNCw1LDAsMCxbWzAsMV1dXSxbOCw0LDUsMCwwLFtbMCwxXV1dLFs5LDQsNSwwLDAsW1swLDFdXV0sWzYsNSw1LDEs"
    "MCxbWzAsMV1dXSxbNyw1LDUsMSwwLFtbMCwxXV1dLFs4LDUsNSwxLDAsW1swLDFdXV0sWzksNSw1LDEsMCxbWzAsMV1dXSxbNiw2LDUsMSwwLFtbMCwxXV1d"
    "LFs3LDYsNSwxLDAsW1swLDFdXV0sWzgsNiw1LDEsMCxbWzAsMV1dXSxbOSw2LDUsMSwwLFtbMCwxXV1dLFs2LDcsNSwxLDAsW1swLDFdXV0sWzcsNyw1LDEs"
    "MCxbWzAsMV1dXSxbOCw3LDUsMSwwLFtbMCwxXV1dLFs5LDcsNSwxLDAsW1swLDFdXV0sWzYsOCw1LDEsMCxbWzAsMV1dXSxbNyw4LDUsMSwwLFtbMCwxXV1d"
    "LFs4LDgsNSwxLDAsW1swLDFdXV0sWzksOCw1LDEsMCxbWzAsMV1dXSxbNiw5LDUsMSwwLFtbMCwxXV1dLFs3LDksNSwxLDAsW1swLDFdXV0sWzgsOSw1LDEs"
    "MCxbWzAsMV1dXSxbOSw5LDUsMSwwLFtbMCwxXV1dLFs2LDEwLDUsMSwwLFtbMCwxXV1dLFs3LDEwLDUsMSwwLFtbMCwxXV1dLFs4LDEwLDUsMSwwLFtbMCwx"
    "XV1dLFs5LDEwLDUsMSwwLFtbMCwxXV1dLFs0LDIzLDUsNSw0LFtbNCwxXV1dLFs1LDIzLDUsNSw0LFtbNCwxXV1dLFsxMCwyMyw1LDUsOCxbWzgsMV1dXSxb"
    "MTEsMjMsNSw1LDgsW1s4LDFdXV0sWzQsMjMsNiw1LDQsW1s0LDFdXV0sWzUsMjMsNiw1LDQsW1s0LDFdXV0sWzEwLDIzLDYsNSw4LFtbOCwxXV1dLFsxMSwy"
    "Myw2LDUsOCxbWzgsMV1dXV19"
)
DATA = json.loads(base64.b64decode(PAYLOAD).decode("utf-8"))
SOURCE_ID = str(DATA.get("sourceId") or "pixelbug")
HEIGHT = float(DATA.get("dimensions", [1, 1, 1])[1])

def clean_mode():
    active = bpy.context.view_layer.objects.active
    if active and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except RuntimeError:
            pass
    bpy.ops.object.select_all(action="DESELECT")

def remove_previous():
    for collection in list(bpy.data.collections):
        if str(collection.get("pixel_bug_source_id", "")) != SOURCE_ID:
            continue
        for obj in list(collection.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(collection)
    for datablocks in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for block in list(datablocks):
            if str(block.get("pixel_bug_source_id", "")) == SOURCE_ID and block.users == 0:
                datablocks.remove(block)

def linear_channel(value):
    value = max(0.0, min(float(value), 1.0))
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4

def color_value(value, alpha=1.0):
    clean = str(value or "#ffffff").strip().lstrip("#")
    if len(clean) != 6:
        clean = "ffffff"
    try:
        channels = [int(clean[index:index + 2], 16) / 255.0 for index in (0, 2, 4)]
    except ValueError:
        channels = [1.0, 1.0, 1.0]
    return tuple(linear_channel(channel) for channel in channels) + (float(alpha),)

def set_socket(shader, names, value):
    if not shader:
        return
    for name in names:
        socket = shader.inputs.get(name)
        if socket:
            socket.default_value = value
            return

def create_material(item):
    name, hex_color, kind = item
    alpha = 0.46 if kind == "glass" else 1.0
    rgba = color_value(hex_color, alpha)
    material = bpy.data.materials.new(name=str(name)[:63])
    material["pixel_bug_source_id"] = SOURCE_ID
    material["pixel_bug_color"] = str(hex_color)
    material["pixel_bug_material"] = str(kind)
    material.diffuse_color = rgba
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    set_socket(shader, ("Base Color",), rgba)
    set_socket(shader, ("Metallic",), 0.85 if kind == "metal" else 0.0)
    set_socket(shader, ("Roughness",), 0.24 if kind == "metal" else 0.12 if kind == "glass" else 0.82)
    set_socket(shader, ("Alpha",), alpha)
    if kind in {"glow", "unlit"}:
        set_socket(shader, ("Emission Color", "Emission"), rgba)
        set_socket(shader, ("Emission Strength",), 2.0 if kind == "glow" else 1.0)
    if kind == "glass":
        if hasattr(material, "surface_render_method"):
            material.surface_render_method = "DITHERED"
        elif hasattr(material, "blend_method"):
            material.blend_method = "BLEND"
        if hasattr(material, "use_transparency_overlap"):
            material.use_transparency_overlap = False
    return material

def blender_point(point):
    return (float(point[0]), -float(point[2]), HEIGHT - float(point[1]))

def shared_weights(value):
    return bool(value) and isinstance(value[0], list) and len(value[0]) == 2 and isinstance(value[0][0], (int, float))

def build_mesh(collection, materials):
    vertices = []
    faces = []
    face_materials = []
    weight_buckets = {}
    cubes = DATA.get("cubes", [])
    occupancy = {(int(cube[0]), int(cube[1]), int(cube[2])): int(cube[4]) for cube in cubes}
    face_data = (
        ((0, 1, 0), (2, 6, 7, 3)),
        ((0, -1, 0), (4, 5, 1, 0)),
        ((0, 0, 1), (7, 6, 5, 4)),
        ((0, 0, -1), (1, 2, 3, 0)),
        ((1, 0, 0), (5, 6, 2, 1)),
        ((-1, 0, 0), (3, 7, 4, 0)),
    )
    exposed_only = DATA.get("geometry") == "surface"
    rigid = DATA.get("deformation") == "rigid"
    for cube in cubes:
        x, y, z, material_index, bone_index, weights = cube
        visible_faces = []
        for direction, corners in face_data:
            neighbor = occupancy.get((int(x + direction[0]), int(y + direction[1]), int(z + direction[2])))
            if not exposed_only or neighbor is None or rigid and neighbor != int(bone_index):
                visible_faces.append(corners)
        if not visible_faces:
            continue
        points = (
            (x, y, z),
            (x + 1, y, z),
            (x + 1, y + 1, z),
            (x, y + 1, z),
            (x, y, z + 1),
            (x + 1, y, z + 1),
            (x + 1, y + 1, z + 1),
            (x, y + 1, z + 1),
        )
        start = len(vertices)
        vertices.extend(blender_point(point) for point in points)
        weight_sets = [weights] * 8 if shared_weights(weights) else weights
        for corner_index, assignments in enumerate(weight_sets):
            vertex_index = start + corner_index
            for assignment in assignments:
                group_index = int(assignment[0])
                weight = round(float(assignment[1]), 8)
                weight_buckets.setdefault(group_index, {}).setdefault(weight, []).append(vertex_index)
        for corners in visible_faces:
            faces.append(tuple(start + corner for corner in corners))
            face_materials.append(int(material_index))
    mesh = bpy.data.meshes.new("Pixel Bug Voxel Mesh")
    mesh["pixel_bug_source_id"] = SOURCE_ID
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Pixel Bug Voxel Model", mesh)
    obj["pixel_bug_source_id"] = SOURCE_ID
    obj["pixel_bug_geometry"] = str(DATA.get("geometry") or "surface")
    obj["pixel_bug_deformation"] = str(DATA.get("deformation") or "smooth")
    collection.objects.link(obj)
    for material in materials:
        mesh.materials.append(material)
    for polygon, material_index in zip(mesh.polygons, face_materials):
        polygon.material_index = material_index
        polygon.use_smooth = False
    return obj, weight_buckets

def build_armature(collection):
    armature_data = bpy.data.armatures.new(str(DATA.get("name") or "Pixel Bug Armature")[:63])
    armature_data["pixel_bug_source_id"] = SOURCE_ID
    armature = bpy.data.objects.new(str(DATA.get("name") or "Pixel Bug Armature")[:63], armature_data)
    armature["pixel_bug_source_id"] = SOURCE_ID
    collection.objects.link(armature)
    armature.show_in_front = True
    armature_data.display_type = "OCTAHEDRAL"
    bpy.context.view_layer.objects.active = armature
    armature.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    created = {}
    bones = DATA.get("bones", [])
    for item in bones:
        bone = armature_data.edit_bones.new(str(item.get("name") or "Bone")[:63])
        bone.head = tuple(float(value) for value in item.get("headBlender", [0, 0, 0])[:3])
        bone.tail = tuple(float(value) for value in item.get("tailBlender", [0, 0, 1])[:3])
        if (bone.tail - bone.head).length < 0.0001:
            bone.tail.z += 0.1
        bone.roll = math.radians(float(item.get("rollDegrees", 0.0)))
        if item.get("limitZ"):
            bone.align_roll(Vector(item["limitZ"]))
        bone.use_deform = bool(item.get("deform", True))
        created[str(item.get("id") or bone.name)] = bone
    for item in bones:
        bone = created.get(str(item.get("id") or ""))
        parent = created.get(str(item.get("parentBoneId") or ""))
        if not bone or not parent:
            continue
        bone.parent = parent
        connected = bool(item.get("connected", False)) and (bone.head - parent.tail).length <= 0.0001
        bone.use_connect = connected
        if connected:
            bone.head = parent.tail
    # Target controls
    for chain in DATA.get("ikChains", []):
        end = created.get(chain["endBoneId"])
        upper = created.get(chain["upperBoneId"])
        if not end or not upper or end.parent != upper:
            continue
        size = max(0.2, min(upper.length, end.length) * 0.4)
        target = armature_data.edit_bones.new(end.name + " IK")
        target.head = Vector(chain["target"])
        foot = created.get(chain.get("footBoneId"))
        if foot and foot.parent == end:
            target.tail = target.head + (foot.tail - foot.head)
            target.roll = foot.roll
        else:
            target.tail = target.head + Vector((0, 0, size))
        target.use_deform = False
        pole = armature_data.edit_bones.new(end.name + " Pole")
        pole.head = Vector(chain["pole"])
        pole.tail = pole.head + Vector((0, 0, size))
        pole.use_deform = False
        chain["targetName"] = target.name
        chain["poleName"] = pole.name
    bpy.ops.object.mode_set(mode="OBJECT")
    for item in bones:
        data_bone = armature_data.bones.get(str(item.get("name") or "Bone")[:63])
        if data_bone:
            data_bone["pixel_bug_bone_id"] = str(item.get("id") or "")
            data_bone["pixel_bug_part_id"] = str(item.get("partId") or "")
            data_bone.use_deform = bool(item.get("deform", True))
    return armature

# Pose restoration
def restore_pose(armature):
    skin = {item["id"]: item["matrix"] for item in DATA.get("poseSkin", [])}
    if not skin:
        return
    convert = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, -1, 0, HEIGHT), (0, 0, 0, 1)))
    inverse = convert.inverted()
    bones = sorted(armature.pose.bones, key=lambda bone: len(bone.parent_recursive))
    for bone in bones:
        values = skin.get(bone.bone.get("pixel_bug_bone_id"))
        if not values or len(values) != 16:
            continue
        transform = Matrix(tuple(tuple(values[c * 4 + r] for c in range(4)) for r in range(4)))
        if any(item.get("id") == bone.bone.get("pixel_bug_bone_id") and item.get("rotationLimits") for item in DATA.get("bones", [])):
            bone.rotation_mode = "XYZ"
        bone.matrix = convert @ transform @ inverse @ bone.bone.matrix_local
        bpy.context.view_layer.update()

# Pole calibration
def calibrate_pole(armature, upper, lower, constraint, target, pole):
    bpy.context.view_layer.update()
    origin = upper.head.copy()
    direction = target.head - origin
    if direction.length < 0.0001:
        direction = upper.tail - origin
    if direction.length < 0.0001:
        return
    direction.normalize()
    first, second = (upper.tail - upper.head).length, (lower.tail - lower.head).length
    reach = (abs(first - second) + first + second) * 0.5
    previous = target.location.copy()
    probe = origin + direction * reach
    target.location = target.bone.matrix_local.to_3x3().inverted() @ (probe - target.bone.head_local)
    bpy.context.view_layer.update()
    axis = (target.head - upper.head).normalized()
    toward = pole.head - upper.head
    desired = toward - axis * toward.dot(axis)
    if desired.length < 0.0001:
        target.location = previous
        bpy.context.view_layer.update()
        return
    desired.normalize()
    def evaluate(angle):
        constraint.pole_angle = angle
        bpy.context.view_layer.update()
        delta = upper.tail - upper.head
        bend = delta - axis * delta.dot(axis)
        if bend.length < 0.0001:
            return -2, 0
        bend.normalize()
        return bend.dot(desired), math.atan2(axis.dot(bend.cross(desired)), bend.dot(desired))
    angles = [0, math.pi / 2, -math.pi / 2, math.pi]
    scored = [(evaluate(angle)[0], angle) for angle in angles]
    _, best = max(scored)
    _, difference = evaluate(best)
    for candidate in (best + difference, best - difference):
        angle = math.atan2(math.sin(candidate), math.cos(candidate))
        scored.append((evaluate(angle)[0], angle))
    constraint.pole_angle = max(scored)[1]
    target.location = previous
    bpy.context.view_layer.update()

# Live constraints
def drive_influence(constraint, armature, lower, inverse=False):
    driver = constraint.driver_add("influence").driver
    driver.type = "SCRIPTED"
    variable = driver.variables.new()
    variable.name = "mode"
    variable.type = "SINGLE_PROP"
    variable.targets[0].id = armature
    variable.targets[0].data_path = lower.path_from_id() + '["IK"]'
    driver.expression = "1.0-mode" if inverse else "mode"

def build_ik(armature):
    pose = armature.pose.bones
    by_id = {bone.bone.get("pixel_bug_bone_id"): bone for bone in pose if bone.bone.get("pixel_bug_bone_id")}
    for chain in DATA.get("ikChains", []):
        upper = by_id.get(chain["upperBoneId"])
        lower = by_id.get(chain["endBoneId"])
        target = pose.get(chain.get("targetName", ""))
        pole = pose.get(chain.get("poleName", ""))
        if not upper or not lower or not target or not pole:
            continue
        upper.ik_stretch = 0
        lower.ik_stretch = 0
        constraint = lower.constraints.new("IK")
        constraint.name = "Pixel Bug Limb IK"
        constraint.target = armature
        constraint.subtarget = target.name
        constraint.pole_target = armature
        constraint.pole_subtarget = pole.name
        constraint.chain_count = 2
        constraint.use_tail = True
        constraint.use_stretch = False
        constraint.iterations = 128
        calibrate_pole(armature, upper, lower, constraint, target, pole)
        lower["IK"] = 1.0 if chain.get("enabled", True) else 0.0
        lower.id_properties_ui("IK").update(min=0.0, max=1.0, description="0 = FK, 1 = IK")
        constraint.influence = lower["IK"]
        drive_influence(constraint, armature, lower)
        if DATA.get("deformation") == "smooth":
            upper.bone.bbone_segments = 4
            lower.bone.bbone_segments = 4
            upper.bone.bbone_handle_type_start = "ABSOLUTE"
            upper.bone.bbone_handle_type_end = "TANGENT"
            upper.bone.bbone_custom_handle_end = lower.bone
            lower.bone.bbone_handle_type_start = "TANGENT"
            lower.bone.bbone_custom_handle_start = upper.bone
            lower.bone.bbone_handle_type_end = "ABSOLUTE"
        foot = by_id.get(chain.get("footBoneId"))
        if foot and foot.parent == lower:
            orientation = foot.constraints.new("COPY_ROTATION")
            orientation.name = "Pixel Bug Foot Orientation"
            orientation.target = armature
            orientation.subtarget = target.name
            orientation.target_space = "POSE"
            orientation.owner_space = "POSE"
            orientation.influence = lower["IK"]
            drive_influence(orientation, armature, lower)
        for control in (target, pole):
            control.bone.use_deform = False
            control.bone["pixel_bug_ik_control"] = True
            if hasattr(control.bone, "color"):
                control.bone.color.palette = "THEME04" if control == target else "THEME03"
    bpy.context.view_layer.update()

# Joint limits
def build_limits(armature):
    by_id = {bone.bone.get("pixel_bug_bone_id"): bone for bone in armature.pose.bones}
    limb_modes = {}
    for chain in DATA.get("ikChains", []):
        lower = by_id.get(chain["endBoneId"])
        if lower and "IK" in lower:
            limb_modes[chain["upperBoneId"]] = lower
            limb_modes[chain["endBoneId"]] = lower
    for item in DATA.get("bones", []):
        ranges = item.get("rotationLimits")
        bone = by_id.get(item["id"])
        if not ranges or not bone:
            continue
        bone.rotation_mode = "XYZ"
        constraint = bone.constraints.new("LIMIT_ROTATION")
        constraint.name = "Pixel Bug Joint Limits"
        constraint.owner_space = "LOCAL"
        constraint.use_transform_limit = True
        for axis, bounds in ranges.items():
            minimum = math.radians(bounds["min"])
            maximum = math.radians(bounds["max"])
            setattr(constraint, "use_limit_" + axis, True)
            setattr(constraint, "min_" + axis, minimum)
            setattr(constraint, "max_" + axis, maximum)
            setattr(bone, "use_ik_limit_" + axis, True)
            setattr(bone, "ik_min_" + axis, minimum)
            setattr(bone, "ik_max_" + axis, maximum)
            if abs(maximum-minimum) < 1e-8 and abs(minimum) < 1e-8:
                setattr(bone, "lock_ik_" + axis, True)
        lower = limb_modes.get(item["id"])
        if lower:
            constraint.influence = 1.0 - lower["IK"]
            drive_influence(constraint, armature, lower, True)
    bpy.context.view_layer.update()

def bind_mesh(mesh_obj, armature, weight_buckets):
    groups = []
    for item in DATA.get("bones", []):
        groups.append(mesh_obj.vertex_groups.new(name=str(item.get("name") or "Bone")[:63]))
    for group_index, buckets in weight_buckets.items():
        if group_index < 0 or group_index >= len(groups):
            continue
        group = groups[group_index]
        for weight, indices in buckets.items():
            if indices and weight > 0:
                group.add(indices, float(weight), "REPLACE")
    modifier = mesh_obj.modifiers.new("Pixel Bug Armature", "ARMATURE")
    modifier.object = armature
    modifier.use_vertex_groups = True
    mesh_obj.parent = armature

def finish_import(mesh_obj, armature):
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    armature.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.context.scene.frame_set(1)
    print(f"Pixel Bug imported {len(mesh_obj.data.vertices)} vertices, {len(mesh_obj.data.polygons)} faces, and {len(armature.data.bones)} bones.")

clean_mode()
remove_previous()
collection = bpy.data.collections.new(str(DATA.get("name") or "Pixel Bug Rig")[:63])
collection["pixel_bug_source_id"] = SOURCE_ID
bpy.context.scene.collection.children.link(collection)
materials = [create_material(item) for item in DATA.get("materials", [])]
armature = build_armature(collection)
restore_pose(armature)
build_ik(armature)
build_limits(armature)
mesh_obj, weight_buckets = build_mesh(collection, materials)
bind_mesh(mesh_obj, armature, weight_buckets)
finish_import(mesh_obj, armature)
