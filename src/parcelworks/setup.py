from setuptools import setup

setup(
    name="parcelworks",
    version="0.1.0",
    packages=["parcelworks"],
    data_files=[
        ("share/ament_index/resource_index/packages", ["resource/parcelworks"]),
        ("share/parcelworks", ["package.xml"]),
        ("share/parcelworks/launch", ["launch/warehouse.launch.py"]),
    ],
    install_requires=["setuptools"],
    tests_require=["pytest"],
    zip_safe=False,
    maintainer="Daryl Tan",
    maintainer_email="164448033+BotDoge1202@users.noreply.github.com",
    description="Discrete warehouse dispatch and route simulation.",
    license="Proprietary",
    entry_points={"console_scripts": [
        "fleet = parcelworks.node:main",
        "benchmark = parcelworks.demo:main",
    ]},
)
