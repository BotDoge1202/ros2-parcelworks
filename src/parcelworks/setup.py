from setuptools import setup

setup(
    name="parcelworks",
    version="0.4.0",
    packages=["parcelworks"],
    data_files=[
        ("share/ament_index/resource_index/packages", ["resource/parcelworks"]),
        ("share/parcelworks", ["package.xml"]),
        ("share/parcelworks/launch", ["launch/geylang_bahru.launch.py"]),
    ],
    install_requires=["setuptools"],
    tests_require=["pytest"],
    zip_safe=False,
    maintainer="Daryl Tan",
    maintainer_email="164448033+BotDoge1202@users.noreply.github.com",
    description="Simulated grocery deliveries around Geylang Bahru Market in Singapore.",
    license="Proprietary",
    entry_points={"console_scripts": [
        "fleet = parcelworks.node:main",
        "benchmark = parcelworks.demo:main",
    ]},
)
